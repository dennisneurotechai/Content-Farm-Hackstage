// Tot ce are nevoie publicarea (M3) de la Supabase, ascuns în spatele interfeței PublishStore:
// clipul aprobat cu storyboard-ul și linkul de bilet, postările, linkurile urmărite, clicurile, cifrele.
// Implementarea reală e supabasePublishStore; testele folosesc una în memorie.
import type { SupabaseClient } from '@supabase/supabase-js';
import { MEDIA_BUCKET } from './constants.js';

export interface ClipForPublish {
  id: string; status: string; video_url: string | null; variant: string; script_id: string;
  storyboard: { title?: string; caption?: string; cta?: { text?: string; url?: string } } | null;   // caption: textul scris de creier
  ticket_url: string | null;                                       // din briefs, prin scripts.brief_id
}
export interface PostRow {
  id: string; clip_id: string; platform: string; status: string; external_id: string | null;
  url: string | null; tracked_link: string | null; posted_at: string | null;
  account?: string | null;                                         // id-ul contului Blotato
}

export interface PublishStore {
  getClip(clipId: string): Promise<ClipForPublish | null>;
  activePost(clipId: string, platform: string): Promise<PostRow | null>;   // pending sau published
  insertPost(row: { clip_id: string; platform: string; account: string; tracked_link: string | null }): Promise<PostRow>;
  updatePost(id: string, fields: Partial<Pick<PostRow, 'status' | 'external_id' | 'url' | 'posted_at'>> & { error?: string | null }): Promise<void>;
  insertLink(row: { code: string; target_url: string; clip_id: string; post_id: string }): Promise<void>;
  postsToTrack(): Promise<PostRow[]>;                                // published + pending trimise la Blotato
  clicksByPost(): Promise<Map<string, number>>;
  insertMetrics(rows: { post_id: string; views: number | null; likes: number | null; shares: number | null; sound_uses: number | null; clicks: number }[]): Promise<void>;
  publicUrl(path: string): string;                                  // URL-ul public al unui fișier din media
}

const POST_COLS = 'id, clip_id, platform, status, external_id, url, tracked_link, posted_at, account';

export function supabasePublishStore(db: SupabaseClient, supabaseUrl: string): PublishStore {
  const fail = (what: string, e: { message: string } | null) => { if (e) throw new Error(`${what}: ${e.message}`); };
  return {
    async getClip(clipId) {
      const { data, error } = await db.from('clips')
        .select('id, status, video_url, variant, script_id, scripts(storyboard, briefs(ticket_url))').eq('id', clipId).maybeSingle();
      fail('clips', error);
      if (!data) return null;
      const s = (data as unknown as { scripts: { storyboard: ClipForPublish['storyboard']; briefs: { ticket_url: string | null } | null } | null }).scripts;
      return { id: data.id, status: data.status, video_url: data.video_url, variant: data.variant, script_id: data.script_id,
        storyboard: s?.storyboard ?? null, ticket_url: s?.briefs?.ticket_url ?? s?.storyboard?.cta?.url ?? null };
    },
    async activePost(clipId, platform) {
      const { data, error } = await db.from('posts').select(POST_COLS).eq('clip_id', clipId).eq('platform', platform)
        .in('status', ['pending', 'published']).maybeSingle();
      fail('posts', error);
      return data as PostRow | null;
    },
    async insertPost(row) {
      const { data, error } = await db.from('posts').insert({ ...row, status: 'pending' }).select(POST_COLS).single();
      fail('posts insert', error);
      return data as PostRow;
    },
    async updatePost(id, fields) {
      const { error } = await db.from('posts').update(fields).eq('id', id);
      fail('posts update', error);
    },
    async insertLink(row) {
      const { error } = await db.from('links').insert(row);
      fail('links insert', error);
    },
    async postsToTrack() {
      const { data, error } = await db.from('posts').select(POST_COLS)
        .or('status.eq.published,and(status.eq.pending,external_id.not.is.null)');
      fail('posts', error);
      return data as PostRow[];
    },
    async clicksByPost() {
      const { data, error } = await db.from('post_clicks').select('post_id, clicks');
      fail('post_clicks', error);
      return new Map((data ?? []).map((r: { post_id: string; clicks: number }) => [r.post_id, Number(r.clicks)]));
    },
    async insertMetrics(rows) {
      if (!rows.length) return;
      const { error } = await db.from('metrics').insert(rows);
      fail('metrics insert', error);
    },
    publicUrl: (path) => `${supabaseUrl.replace(/\/+$/, '')}/storage/v1/object/public/${MEDIA_BUCKET}/${path.replace(/^\/+/, '')}`,
  };
}
