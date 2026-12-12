// Teste pentru publish.post și metrics.collect (src/handlers/publish.ts), cu un PublishStore în memorie
// și un Blotato fals: doar clipurile aprobate, linkul urmărit cu UTM, eticheta AI, reluarea fără dubluri,
// eșecul Blotato, așteptarea prea lungă, cifrele potrivite după URL.
import { describe, expect, it } from 'vitest';
import { metricsCollect, publishPost, type PublishDeps } from '../src/handlers/publish.js';
import { createHandlers } from '../src/handlers/index.js';
import type { ClipForPublish, PostRow, PublishStore } from '../src/publish-store.js';
import type { Blotato, PostStatus } from '../../publish/src/blotato.ts';
import type { MontageStore } from '../src/montage-store.js';
import type { Job } from '../src/types.js';

function memStore(clip: Partial<ClipForPublish> | null, posts: PostRow[] = []) {
  const links: { code: string; target_url: string; post_id: string }[] = [];
  const metrics: Record<string, unknown>[] = [];
  const store: PublishStore = {
    async getClip() { return clip && { id: 'c1', status: 'approved', video_url: 'clips/c1/A.mp4', variant: 'A', script_id: 's1',
      storyboard: { title: 'Evadarea', cta: { text: 'Bilete' } }, ticket_url: 'https://bilete.ro/bp', ...clip }; },
    async activePost(c, p) { return posts.find((x) => x.clip_id === c && x.platform === p && ['pending', 'published'].includes(x.status)) ?? null; },
    async insertPost(r) { const p: PostRow = { id: `p${posts.length + 1}`, status: 'pending', external_id: null, url: null, posted_at: null, ...r }; posts.push(p); return p; },
    async updatePost(id, f) { Object.assign(posts.find((x) => x.id === id)!, f); },
    async insertLink(r) { links.push(r); },
    async postsToTrack() { return posts.filter((x) => x.status === 'published' || (x.status === 'pending' && x.external_id)).map((x) => ({ ...x })); },
    async clicksByPost() { return new Map([['p1', 4]]); },
    async insertMetrics(rows) { metrics.push(...rows); },
    publicUrl: (p) => `https://pub/${p}`,
  };
  return { store, posts, links, metrics };
}

function fakeBlotato(statuses: PostStatus['status'][], extra: Partial<PostStatus> = {}) {
  const calls: { op: string; arg?: unknown }[] = [];
  const b = {
    async accounts(p: string) { calls.push({ op: 'accounts', arg: p }); return [{ id: `acc-${p}`, platform: p }]; },
    async uploadMedia(u: string) { calls.push({ op: 'upload', arg: u }); return 'https://database.blotato.io/m.mp4'; },
    async createPost(body: unknown) { calls.push({ op: 'create', arg: body }); return 'sub-1'; },
    async status(id: string) { calls.push({ op: 'status', arg: id }); const s = statuses.length > 1 ? statuses.shift()! : statuses[0];
      return { postSubmissionId: id, status: s, ...(s === 'published' ? { publicUrl: 'https://www.tiktok.com/@t/video/9' } : {}), ...extra }; },
    async published() { calls.push({ op: 'published' }); return [{ id: 'x', postUrl: 'https://tiktok.com/@t/video/9/', postTime: null, accountId: null, metrics: { viewsCount: '1500', likesCount: '80', sharesCount: '12' } }]; },
  } as unknown as Blotato;
  return { b, calls };
}

const job = (input: Record<string, unknown>): Job => ({ id: 'j', type: 'publish.post', input, status: 'running', provider: 'blotato',
  model: null, attempts: 1, max_attempts: 3, script_id: null, clip_id: null, avatar_id: null });
const deps = (store: PublishStore, blotato: Blotato, extra: Partial<PublishDeps> = {}): PublishDeps =>
  ({ store, blotato, supabaseUrl: 'https://p.supabase.co', accounts: { instagram: 'acc-instagram', tiktok: 'acc-tiktok' }, sleep: async () => {}, poll: { intervalMs: 1, maxMs: 1000 }, ...extra });

describe('publish.post', () => {
  it('clip neaprobat: refuz, niciun apel Blotato', async () => {
    const { store } = memStore({ status: 'draft' }); const { b, calls } = fakeBlotato(['published']);
    await expect(publishPost(deps(store, b))(job({ clip_id: 'c1', platform: 'tiktok' }))).rejects.toThrow(/nu e aprobat/);
    expect(calls).toEqual([]);
  });

  it('platformă greșită: refuz', async () => {
    const { store } = memStore({}); const { b } = fakeBlotato(['published']);
    await expect(publishPost(deps(store, b))(job({ clip_id: 'c1', platform: 'youtube' }))).rejects.toThrow(/platformă/);
  });

  it('clip aprobat: postare + link urmărit cu UTM, video urcat de la URL-ul public, eticheta AI, publicat', async () => {
    const { store, posts, links } = memStore({}); const { b, calls } = fakeBlotato(['in-progress', 'published']);
    const r = await publishPost(deps(store, b))(job({ clip_id: 'c1', platform: 'tiktok' }));
    expect(r.output).toMatchObject({ post_id: 'p1', status: 'published', url: 'https://www.tiktok.com/@t/video/9' });
    expect(posts[0]).toMatchObject({ status: 'published', external_id: 'sub-1', account: 'acc-tiktok' });
    expect(posts[0].tracked_link).toMatch(/^https:\/\/p\.supabase\.co\/functions\/v1\/go\/[a-z0-9]{8}$/);
    expect(links[0].target_url).toMatch(/^https:\/\/bilete\.ro\/bp\?utm_source=tiktok&utm_medium=social&utm_campaign=contentfarm&utm_content=A-/);
    expect(calls.find((c) => c.op === 'upload')!.arg).toBe('https://pub/clips/c1/A.mp4');
    const body = calls.find((c) => c.op === 'create')!.arg as { post: { content: { text: string }; target: { isAiGenerated: boolean } } };
    expect(body.post.target.isAiGenerated).toBe(true);
    expect(body.post.content.text).toContain(posts[0].tracked_link!);
    expect(body.post.content.text).toMatch(/Conținut generat cu AI\.$/);
  });

  it('contul vine doar din .env (fără ghicit), fără link când scriptul n-are bilet', async () => {
    const { store, posts, links } = memStore({ ticket_url: null }); const { b, calls } = fakeBlotato(['published']);
    await publishPost(deps(store, b, { accounts: { instagram: 'ig-fix' } }))(job({ clip_id: 'c1', platform: 'instagram' }));
    expect(calls.some((c) => c.op === 'accounts')).toBe(false);
    expect(posts[0]).toMatchObject({ account: 'ig-fix', tracked_link: null }); expect(links).toEqual([]);
    const m = memStore({});
    await expect(publishPost(deps(m.store, b, { accounts: {} }))(job({ clip_id: 'c1', platform: 'tiktok' }))).rejects.toThrow(/BLOTATO_ACCOUNT_TIKTOK/);
  });

  it('textul postării: storyboard.caption (scris de creier) când jobul n-are caption', async () => {
    const { store } = memStore({ storyboard: { title: 'T', caption: 'Planul e pe mine. #evadare' } }); const { b, calls } = fakeBlotato(['published']);
    await publishPost(deps(store, b))(job({ clip_id: 'c1', platform: 'tiktok' }));
    expect((calls.find((c) => c.op === 'create')!.arg as { post: { content: { text: string } } }).post.content.text).toMatch(/^Planul e pe mine\. #evadare\n\nhttps/);
  });

  it('confidențialitatea TikTok din job bate .env', async () => {
    const { store } = memStore({}); const { b, calls } = fakeBlotato(['published']);
    await publishPost(deps(store, b, { tiktokPrivacy: 'PUBLIC_TO_EVERYONE' }))(job({ clip_id: 'c1', platform: 'tiktok', tiktok_privacy: 'SELF_ONLY' }));
    expect((calls.find((c) => c.op === 'create')!.arg as { post: { target: { privacyLevel: string } } }).post.target.privacyLevel).toBe('SELF_ONLY');
  });

  it('reluare cu postare deja trimisă: doar verifică starea, nu urcă și nu postează din nou', async () => {
    const { store, posts } = memStore({}, [{ id: 'p1', clip_id: 'c1', platform: 'tiktok', status: 'pending', external_id: 'sub-9', url: null, tracked_link: null, posted_at: null }]);
    const { b, calls } = fakeBlotato(['published']);
    await publishPost(deps(store, b))(job({ clip_id: 'c1', platform: 'tiktok' }));
    expect(calls.map((c) => c.op)).toEqual(['status']); expect(posts).toHaveLength(1); expect(posts[0].status).toBe('published');
  });

  it('deja publicat: sărit', async () => {
    const { store } = memStore({}, [{ id: 'p1', clip_id: 'c1', platform: 'tiktok', status: 'published', external_id: 's', url: 'u', tracked_link: null, posted_at: 'x' }]);
    const { b, calls } = fakeBlotato(['published']);
    expect((await publishPost(deps(store, b))(job({ clip_id: 'c1', platform: 'tiktok' }))).output).toMatchObject({ skipped: true });
    expect(calls).toEqual([]);
  });

  it('Blotato refuză: postarea devine failed, jobul aruncă (reluarea face postare nouă)', async () => {
    const { store, posts } = memStore({}); const { b } = fakeBlotato(['failed'], { errorMessage: 'Unsupported media type' });
    await expect(publishPost(deps(store, b))(job({ clip_id: 'c1', platform: 'instagram' }))).rejects.toThrow(/Unsupported media type/);
    expect(posts[0]).toMatchObject({ status: 'failed', error: 'Unsupported media type' });
  });

  it('publicarea durează: jobul se încheie cu pending', async () => {
    const { store, posts } = memStore({}); const { b } = fakeBlotato(['in-progress']);
    const r = await publishPost(deps(store, b, { poll: { intervalMs: 1, maxMs: 0 } }))(job({ clip_id: 'c1', platform: 'tiktok' }));
    expect(r.output).toMatchObject({ status: 'pending' }); expect(posts[0].status).toBe('pending');
  });
});

describe('metrics.collect', () => {
  it('termină postările pending, potrivește după URL, scrie cifrele și clicurile noastre', async () => {
    const { store, metrics, posts } = memStore({}, [
      { id: 'p1', clip_id: 'c1', platform: 'tiktok', status: 'pending', external_id: 'sub-1', url: null, tracked_link: null, posted_at: null },
      { id: 'p2', clip_id: 'c2', platform: 'instagram', status: 'published', external_id: 'sub-2', url: 'https://instagram.com/reel/zz', tracked_link: null, posted_at: '2026-12-12T12:00:00Z' },
    ]);
    const { b } = fakeBlotato(['published']);
    const r = await metricsCollect(deps(store, b))(job({}));
    expect(posts[0].status).toBe('published');
    expect(r.output).toEqual({ posts: 2, finished: 1, matched: 1 });
    expect(metrics).toEqual([
      { post_id: 'p1', views: 1500, likes: 80, shares: 12, sound_uses: null, clicks: 4 },
      { post_id: 'p2', views: null, likes: null, shares: null, sound_uses: null, clicks: 0 },
    ]);
  });
});

describe('registrul', () => {
  it('fără cheia Blotato nu cere joburile de publicare; cu ea, da', () => {
    const base = { montage: {} as MontageStore, tmpDir: '/x' };   // fără edits: edit.apply nu se cere
    expect(Object.keys(createHandlers(base))).toEqual(['noop', 'montage.render', 'montage.export_xml']);
    const { store } = memStore({}); const { b } = fakeBlotato(['published']);
    expect(Object.keys(createHandlers({ ...base, publish: deps(store, b) }))).toEqual(['noop', 'montage.render', 'montage.export_xml', 'publish.post', 'metrics.collect']);
  });
});
