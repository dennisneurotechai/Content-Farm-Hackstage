// Handlerele publicării (M3), contractul din docs/02-plan.md:
// publish.post { clip_id, platform, caption?, tiktok_privacy? }: publică un clip APROBAT pe Instagram (Reel) sau TikTok prin Blotato,
//   cu eticheta AI și linkul urmărit spre bilet; scrie posts (+ links). Reluarea nu dublează postarea.
// metrics.collect {}: termină postările rămase pending și scrie în metrics cifrele Blotato + clicurile noastre.
// Pus în coadă de trigger-ul de aprobare (migrarea 4) și de pg_cron, din oră în oră.
import { PLATFORMS, PUBLISH_POLL, type Platform } from '../../../publish/src/constants.ts';
import type { Blotato, PostStatus } from '../../../publish/src/blotato.ts';
import { caption, postBody } from '../../../publish/src/post.ts';
import { newCode, trackedUrl, withUtm } from '../../../publish/src/link.ts';
import { matchPublished, toMetricsRow } from '../../../publish/src/metrics.ts';
import type { PostRow, PublishStore } from '../publish-store.js';
import type { Handler } from '../types.js';

export interface PublishDeps {
  store: PublishStore;
  blotato: Blotato;
  supabaseUrl: string;
  accounts: Partial<Record<Platform, string>>;                       // id-urile Blotato din .env; obligatorii (în Blotato sunt și conturi personale)
  tiktokPrivacy?: string;
  sleep?: (ms: number) => Promise<void>;
  poll?: { intervalMs: number; maxMs: number };
}

const isPlatform = (p: unknown): p is Platform => (PLATFORMS as readonly unknown[]).includes(p);

/** Scrie în posts rezultatul unei stări Blotato. */
async function applyStatus(store: PublishStore, post: PostRow, st: PostStatus): Promise<string> {
  if (st.status === 'published') {
    await store.updatePost(post.id, { status: 'published', url: st.publicUrl ?? null, posted_at: new Date().toISOString(), error: null });
  } else if (st.status === 'failed') {
    await store.updatePost(post.id, { status: 'failed', error: st.errorMessage ?? 'eșuat în Blotato' });
  }
  return st.status;
}

export function publishPost(d: PublishDeps): Handler {
  const sleep = d.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const poll = d.poll ?? PUBLISH_POLL;
  return async (job) => {
    const clipId = (job.input.clip_id as string | undefined) ?? job.clip_id;
    const platform = job.input.platform;
    if (!clipId) throw new Error('publish.post: lipsește clip_id');
    if (!isPlatform(platform)) throw new Error(`publish.post: platformă necunoscută „${String(platform)}”`);
    const clip = await d.store.getClip(clipId);
    if (!clip) throw new Error(`clipul ${clipId} nu există`);
    if (clip.status !== 'approved') throw new Error(`clipul ${clipId} nu e aprobat (status ${clip.status}): nu publicăm fără om`);
    if (!clip.video_url) throw new Error(`clipul ${clipId} nu are video`);

    let post = await d.store.activePost(clipId, platform);
    if (post?.status === 'published') return { output: { post_id: post.id, platform, status: 'published', url: post.url, skipped: true } };

    if (!post?.external_id) {
      // contul Blotato vine doar din .env: în același Blotato sunt și conturi personale, nu ghicim
      const accountId = d.accounts[platform];
      if (!accountId) throw new Error(`lipsește BLOTATO_ACCOUNT_${platform.toUpperCase()} în worker/.env`);
      if (!post) {
        // linkul urmărit, doar dacă scriptul are link de bilet
        const code = clip.ticket_url ? newCode() : null;
        post = await d.store.insertPost({ clip_id: clipId, platform, account: accountId, tracked_link: code ? trackedUrl(d.supabaseUrl, code) : null });
        if (code) await d.store.insertLink({ code, target_url: withUtm(clip.ticket_url!, platform, `${clip.variant}-${code}`), clip_id: clipId, post_id: post.id });
      }
      const media = await d.blotato.uploadMedia(d.store.publicUrl(clip.video_url));
      // textul: din job, altfel cel scris de creier în storyboard, altfel titlu + CTA
      const text = caption({ custom: (job.input.caption as string | undefined) ?? clip.storyboard?.caption, title: clip.storyboard?.title,
        ctaText: clip.storyboard?.cta?.text, link: post.tracked_link ?? undefined });
      // confidențialitatea TikTok: din job (probe: SELF_ONLY), altfel din .env, altfel publică
      const privacy = (job.input.tiktok_privacy as string | undefined) ?? d.tiktokPrivacy;
      const sub = await d.blotato.createPost(postBody(platform, accountId, text, media, privacy));
      await d.store.updatePost(post.id, { external_id: sub });
      post = { ...post, external_id: sub };
    }

    // așteptăm publicarea; dacă durează, metrics.collect o termină
    const t0 = Date.now();
    for (;;) {
      const st = await d.blotato.status(post.external_id!);
      const s = await applyStatus(d.store, post, st);
      if (s === 'failed') throw new Error(`Blotato a refuzat postarea pe ${platform}: ${st.errorMessage ?? 'fără mesaj'}`);
      if (s === 'published') return { output: { post_id: post.id, platform, status: 'published', url: st.publicUrl ?? null, tracked_link: post.tracked_link } };
      if (Date.now() - t0 >= poll.maxMs) return { output: { post_id: post.id, platform, status: 'pending', note: 'o termină metrics.collect' } };
      await sleep(poll.intervalMs);
    }
  };
}

export function metricsCollect(d: PublishDeps): Handler {
  return async () => {
    const posts = await d.store.postsToTrack();
    let finished = 0;
    for (const p of posts.filter((x) => x.status === 'pending')) {
      if ((await applyStatus(d.store, p, await d.blotato.status(p.external_id!))) === 'published') finished++;
    }
    const live = (await d.store.postsToTrack()).filter((x) => x.status === 'published');
    if (!live.length) return { output: { posts: 0, finished, matched: 0 } };
    // de la cea mai veche postare, cu o zi rezervă
    const oldest = Math.min(...live.map((p) => Date.parse(p.posted_at ?? new Date().toISOString())));
    const items = await d.blotato.published(new Date(oldest - 86_400_000).toISOString(), PLATFORMS);
    const clicks = await d.store.clicksByPost();
    const match = matchPublished(live.map((p) => ({ id: p.id, url: p.url, account: p.account ?? null, posted_at: p.posted_at })), items);
    const rows = live.map((p) => ({ post_id: p.id, ...toMetricsRow(match.get(p.id)?.metrics ?? null, clicks.get(p.id) ?? 0) }));
    const matched = match.size;
    await d.store.insertMetrics(rows);
    return { output: { posts: live.length, finished, matched } };
  };
}
