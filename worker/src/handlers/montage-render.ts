// Handlerul jobului montage.render (M2), contractul din docs/02-plan.md:
// input { script_id, variant?, overrides? } → aplică overrides-urile variantei (alt hook, text, sunet), descarcă cadrele video (și muzica) ale scriptului,
// analizează piesa (beat-uri, drop), face timeline-ul regizat (docs/12-regie.md §5), randează MP4 1080x1920, îl urcă în media/clips/<clip_id>/<variant>.mp4
// și scrie video_url + timeline în clips. Cost zero (rulează pe lab).
import { mkdir, rm, stat } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { buildTimeline, type ShotMedia } from '../../../montage/src/timeline.ts';
import { probe } from '../../../montage/src/probe.ts';
import { analyzeMusic, type MusicInfo } from '../../../montage/src/music.ts';
import { render } from '../../../montage/src/render.ts';
import { MAX_UPLOAD_BYTES } from '../../../montage/src/constants.ts';
import { applyOverrides, parseOverrides } from '../../../montage/src/variants.ts';
import { DEFAULT_VARIANT } from '../constants.js';
import type { AssetRow, MontageStore } from '../montage-store.js';
import type { Handler } from '../types.js';

/** Cel mai nou asset de fiecare shot_index (la refacerea unui cadru rămân mai multe rânduri). */
export function latestPerShot(assets: AssetRow[], kind: string): AssetRow[] {
  const best = new Map<number, AssetRow>();
  for (const a of assets) {
    if (a.kind !== kind || a.shot_index === null) continue;
    const cur = best.get(a.shot_index);
    if (!cur || a.created_at > cur.created_at) best.set(a.shot_index, a);
  }
  return [...best.values()].sort((a, b) => a.shot_index! - b.shot_index!);
}

/** Construiește handlerul cu accesul la date și folderul temporar (worker/tmp/). */
export function montageRender(store: MontageStore, tmpRoot: string): Handler {
  return async (job) => {
    const scriptId = (job.input.script_id as string | undefined) ?? job.script_id;
    if (!scriptId) throw new Error('montage.render: lipsește script_id');
    const variant = (job.input.variant as string | undefined) ?? DEFAULT_VARIANT;
    const overrides = parseOverrides(job.input.overrides);              // înainte de orice descărcare: eroare clară, rapidă
    const dir = join(tmpRoot, job.id);
    await mkdir(dir, { recursive: true });
    try {
      const [base, assets] = await Promise.all([store.getStoryboard(scriptId), store.listAssets(scriptId)]);
      const sb = applyOverrides(base, overrides);
      const videos = latestPerShot(assets, 'video');
      if (!videos.length) throw new Error(`niciun video în assets pentru scriptul ${scriptId}`);

      // cadrele: descărcate și măsurate (durata reală, dacă au sunet)
      const local: Record<string, string> = {};
      const media: ShotMedia[] = [];
      for (const v of videos) {
        const file = join(dir, `shot-${v.shot_index}${extname(v.url.split('?')[0]) || '.mp4'}`);
        await store.download(v.url, file);
        const p = await probe(file);
        if (!p.has_video) throw new Error(`asset-ul ${v.id} nu are imagine video`);
        local[v.url] = file;
        media.push({ shot_index: v.shot_index!, src: v.url, duration_s: p.duration_s, has_audio: p.has_audio });
      }

      // muzica: overrides.music (null = fără), altfel asset kind='music' fără shot_index (cel mai nou), altfel storyboard.music.asset
      const musicRow = assets.filter((a) => a.kind === 'music' && a.shot_index === null).sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
      const musicSrc = 'music' in overrides ? overrides.music ?? undefined : musicRow?.url ?? sb.music?.asset;
      let musicInfo: MusicInfo | undefined;
      if (musicSrc) {
        const file = join(dir, `music${extname(musicSrc.split('?')[0]) || '.mp3'}`);
        await store.download(musicSrc, file);
        musicInfo = await analyzeMusic(file);                            // beat-urile și drop-ul, pentru tăieturi
        local[musicSrc] = file;
      }

      const timeline = buildTimeline(sb, media, musicSrc, musicInfo);
      if (Object.keys(overrides).length) timeline.overrides = { ...overrides };
      const clipId = await store.findOrCreateClip(scriptId, variant);
      const out = join(dir, 'out.mp4');
      await render(timeline, local, out, dir);
      const size = (await stat(out)).size;
      if (size > MAX_UPLOAD_BYTES) throw new Error(`clipul are ${(size / 1048576).toFixed(1)} MB, peste limita de 50 MB`);

      const path = `clips/${clipId}/${variant}.mp4`;
      await store.upload(path, out, 'video/mp4');
      await store.updateClip(clipId, { video_url: path, timeline });
      return {
        output: { clip_id: clipId, variant, video_url: path, duration_s: timeline.duration_s, size_bytes: size, shots: timeline.tracks[0].items.length, music: !!musicSrc,
          ...(musicInfo && { bpm: musicInfo.bpm ?? null, drop_s: musicInfo.drop_s ?? null, music_in_s: timeline.tracks.find((t) => t.kind === 'music')?.items[0]?.in_s ?? null }) },
        costUsd: 0,                                                      // FFmpeg pe lab
      };
    } finally {
      await rm(dir, { recursive: true, force: true });                   // nimic nu rămâne pe disc
    }
  };
}
