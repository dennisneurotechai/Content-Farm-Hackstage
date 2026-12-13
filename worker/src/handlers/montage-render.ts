// Handlerul jobului montage.render (M2), contractul din docs/02-plan.md:
// input { script_id, variant?, overrides? } → aplică overrides-urile variantei (alt hook, text, sunet), descarcă cadrele video (și muzica) ale scriptului,
// analizează piesa (beat-uri, drop) și fiecare cadru (vorbire, fețe, cadre arse, sunet: montage/src/analysis.ts, cu cache pe disc),
// generează efectele sonore care lipsesc (ElevenLabs, dacă există cheia), face cardul final din primul cadru,
// face timeline-ul regizat (docs/12-regie.md §5), randează MP4 1080x1920 la -14 LUFS, îl urcă în media/clips/<clip_id>/<variant>.mp4
// și scrie video_url + timeline în clips. Costul: doar efectele sonore noi (montajul rulează pe lab).
// O analiză care cade nu oprește montajul: se notează în output.notes.
import { mkdir, rm, stat } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { buildTimeline, type ShotAnalysis, type ShotMedia, type TimelineExtras } from '../../../montage/src/timeline.ts';
import { analyzeShot } from '../../../montage/src/analysis.ts';
import { makeEndCard } from '../../../montage/src/card.ts';
import { measure } from '../../../montage/src/loudness.ts';
import { END_CARD, TRANSITIONS } from '../../../montage/src/constants.ts';
import { ensureSfx, type SfxClient } from '../sfx.js';
import { probe } from '../../../montage/src/probe.ts';
import { analyzeMusic, type MusicInfo } from '../../../montage/src/music.ts';
import { render } from '../../../montage/src/render.ts';
import { MAX_UPLOAD_BYTES } from '../../../montage/src/constants.ts';
import { applyOverrides, parseOverrides } from '../../../montage/src/variants.ts';
import { DEFAULT_VARIANT, POSTER } from '../constants.js';
import { makePoster, posterPath } from '../poster.js';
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

/**
 * Ce mai poate folosi montajul: clientul de efecte sonore, folderul de cache al analizelor (lipsă = fără cache)
 * și analyze: false = fără analizele cadrelor (subtitrările din storyboard, ca înainte de M2e; folosit în teste).
 */
export interface RenderOptions { sfx?: SfxClient; cacheDir?: string; analyze?: boolean }

/** Construiește handlerul cu accesul la date și folderul temporar (worker/tmp/). */
export function montageRender(store: MontageStore, tmpRoot: string, opts: RenderOptions = {}): Handler {
  return async (job) => {
    const scriptId = (job.input.script_id as string | undefined) ?? job.script_id;
    if (!scriptId) throw new Error('montage.render: lipsește script_id');
    const variant = (job.input.variant as string | undefined) ?? DEFAULT_VARIANT;
    const overrides = parseOverrides(job.input.overrides);              // înainte de orice descărcare: eroare clară, rapidă
    const dir = join(tmpRoot, job.id);
    await mkdir(dir, { recursive: true });
    try {
      const [base, assets0] = await Promise.all([store.getStoryboard(scriptId), store.listAssets(scriptId)]);
      const sb = applyOverrides(base, overrides);
      const notes: string[] = [];
      // efectele sonore care lipsesc (M3c), înainte de citirea finală a assets
      let sfxCost = 0, assets = assets0;
      if (opts.sfx && !('sfx' in overrides && overrides.sfx === false)) {
        const r = await ensureSfx(store, opts.sfx, scriptId, sb, assets0, dir);
        sfxCost = r.costUsd; notes.push(...r.notes);
        if (r.created.length) assets = await store.listAssets(scriptId);
      }
      const videos = latestPerShot(assets, 'video');
      if (!videos.length) throw new Error(`niciun video în assets pentru scriptul ${scriptId}`);

      // cadrele: descărcate și măsurate (durata reală, dacă au sunet)
      const local: Record<string, string> = {};
      const media: ShotMedia[] = [];
      const analysis: Record<number, ShotAnalysis> = {};
      for (const v of videos) {
        const file = join(dir, `shot-${v.shot_index}${extname(v.url.split('?')[0]) || '.mp4'}`);
        await store.download(v.url, file);
        const p = await probe(file);
        if (!p.has_video) throw new Error(`asset-ul ${v.id} nu are imagine video`);
        local[v.url] = file;
        media.push({ shot_index: v.shot_index!, src: v.url, duration_s: p.duration_s, has_audio: p.has_audio });
        // vorbirea, fețele, cadrele arse, sunetul (M2d–M2g); în cache după id-ul asset-ului
        if (opts.analyze === false) continue;
        const a = await analyzeShot(file, p.duration_s, opts.cacheDir ? { dir: opts.cacheDir, key: v.id } : undefined, p.has_audio);
        analysis[v.shot_index!] = a.analysis;
        notes.push(...a.notes.map((n) => `cadrul ${v.shot_index}: ${n}`));
      }

      // efectele sonore ale cadrelor (cel mai nou pe cadru), dacă varianta nu le scoate
      const sfx: Record<number, { src: string; lufs?: number }> = {};
      if (!('sfx' in overrides && overrides.sfx === false)) {
        for (const x of latestPerShot(assets, 'sfx')) {
          const file = join(dir, `sfx-${x.shot_index}${extname(x.url.split('?')[0]) || '.mp3'}`);
          try { await store.download(x.url, file); local[x.url] = file; sfx[x.shot_index!] = { src: x.url, lufs: (await measure(file)).integrated_lufs }; }
          catch (e) { notes.push(`sfx cadrul ${x.shot_index}: ${(e as Error).message.slice(0, 200)}`); }
        }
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

      const clipId = await store.findOrCreateClip(scriptId, variant);
      // cardul final (M2g): fundalul din primul cadru al clipului, textul din cta.text; varianta îl poate scoate
      const extras: TimelineExtras = { analysis, sfx };
      const ctaText = sb.cta?.text?.trim();
      if (ctaText && !('end_card' in overrides && overrides.end_card === false)) {
        const first = sb.order?.[0] ?? Math.min(...media.map((m) => m.shot_index));
        const firstMedia = media.find((m) => m.shot_index === first) ?? media[0];
        const cardFile = join(dir, END_CARD.file), cardPath = `clips/${clipId}/${variant}-card.mp4`;
        try {
          await makeEndCard(local[firstMedia.src], analysis[firstMedia.shot_index]?.clean?.[0] ?? TRANSITIONS.headSkipS, cardFile);
          await store.upload(cardPath, cardFile, 'video/mp4');
          local[cardPath] = cardFile;
          extras.endCard = { src: cardPath, text: ctaText };
        } catch (e) { notes.push(`card final: ${(e as Error).message.slice(0, 200)}`); }
      }
      const timeline = buildTimeline(sb, media, musicSrc, musicInfo, extras);
      if (Object.keys(overrides).length) timeline.overrides = { ...overrides };
      const out = join(dir, 'out.mp4');
      const report = await render(timeline, local, out, dir);
      const size = (await stat(out)).size;
      if (size > MAX_UPLOAD_BYTES) throw new Error(`clipul are ${(size / 1048576).toFixed(1)} MB, peste limita de 50 MB`);

      const loud = await measure(out);                                   // verificarea M2d, pe fișierul final

      const path = `clips/${clipId}/${variant}.mp4`;
      await store.upload(path, out, 'video/mp4');
      await store.updateClip(clipId, { video_url: path, timeline, ai_label: !sb.source_footage });   // CC4: filmarea reală nu e „generată”
      // Posterul (WebP mic) lângă MP4, pentru listele din web/: o eroare aici nu strică clipul, doar intră în note
      try { const pf = join(dir, 'poster.webp'); await makePoster(out, pf); await store.upload(posterPath(path), pf, POSTER.contentType); }
      catch (e) { notes.push(`poster: ${(e as Error).message.slice(0, 200)}`); }
      const items = (k: string) => timeline.tracks.find((t) => t.kind === k)?.items ?? [];
      return {
        output: { clip_id: clipId, variant, video_url: path, duration_s: timeline.duration_s, size_bytes: size,
          shots: items('video').filter((v) => !v.card).length, music: !!musicSrc, end_card: !!extras.endCard, sfx: Object.keys(sfx).map(Number),
          lufs: loud.integrated_lufs, true_peak_db: loud.true_peak_dbtp, ...report, subtitles: items('subtitles').length, notes,
          ...(musicInfo && { bpm: musicInfo.bpm ?? null, drop_s: musicInfo.drop_s ?? null, music_in_s: items('music')[0]?.in_s ?? null }) },
        costUsd: sfxCost,                                                // doar efectele sonore noi; FFmpeg și analizele rulează pe lab
      };
    } finally {
      await rm(dir, { recursive: true, force: true });                   // nimic nu rămâne pe disc
    }
  };
}
