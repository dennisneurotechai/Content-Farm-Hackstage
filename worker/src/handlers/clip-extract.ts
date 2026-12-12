// Handlerul jobului clip.extract (K1, clipping din emisiuni): input { url } (YouTube etc., prin yt-dlp) sau { file } (cale în media,
// ex. uploads/episod.mp4, sub 50 MB), plus opțional { title, count (5–10), cta, rights, preset: 'headline' (implicit) | 'vertical',
// format (rețeta unui trend din radar, pentru Claude), avoid ([[start_s, end_s], ...] deja folosite, nu se mai aleg) }. rights: cine deține drepturile (obligatoriu:
// lucrăm doar pe conținut pentru care avem drept). Pași: descărcare → Whisper pe tot episodul → Claude alege momentele → potrivire pe cuvinte
// → pentru fiecare moment: tăiere 9:16 cu cadraj pe față, script nou cu storyboard source_footage, asset video, joburi montage.render
// headline / signature / clean, fiecare cu hook-ul ei (CC4). CC3: două fețe care nu încap în 9:16 sau o tăietură cu eșantioane
// fără față întreagă (QA YuNet) trec momentul pe presetul Headline (banda 16:9 cu amândoi)
// (subtitrări block / word / karaoke). Costul: doar Claude (restul rulează pe lab). Cine îl cere: interfața sau oricine scrie în jobs.
import { mkdir, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { CLIPPING, MAX_UPLOAD_BYTES } from '../../../montage/src/constants.ts';
import { probe } from '../../../montage/src/probe.ts';
import { snapMoments, transcriptForPrompt, type Moment } from '../../../montage/src/clipping.ts';
import { cropPlan, cutLandscape, cutVertical, downloadUrl, faceCheck, transcribeEpisode } from '../../../montage/src/clip-cut.ts';
import { CLIP_PRESETS, CLIP_VARIANTS } from '../constants.js';
import type { ClipStore } from '../clip-store.js';
import type { MomentPicker } from '../clip-claude.js';
import type { MontageStore } from '../montage-store.js';
import type { Handler } from '../types.js';

export interface ClipExtractDeps {
  clips: ClipStore; montage: MontageStore; pick: MomentPicker; tmpDir: string; log?: (m: string) => void;
  transcribe?: typeof transcribeEpisode;                               // testele dau o transcriere fixă; implicit Whisper
  faceCheck?: typeof faceCheck;                                         // CC3 QA: testele dau rezultatul; implicit YuNet pe tăietură
}

/** Titlurile de sus ale momentului Headline, câte unul pe variantă: headline-ul (sau hook-ul), apoi cele diferite de el. */
export function headlines(m: Moment): string[] {
  const first = m.headline || m.hook;
  return [first, ...(m.headlines ?? []).map((h) => h.trim()).filter((h) => h && h !== first)];
}

/** Hook-urile momentului, câte unul pe variantă (CC4): primul e mereu hook-ul principal, apoi cele diferite de el, fără goluri. */
export function hooks(m: Moment): string[] {
  return [m.hook, ...(m.hooks ?? []).map((h) => h.trim()).filter((h) => h && h !== m.hook)];
}

export function clipExtract(d: ClipExtractDeps): Handler {
  const log = d.log ?? console.log;
  return async (job) => {
    const url = job.input.url as string | undefined, file = job.input.file as string | undefined;
    if (!url === !file) throw new Error('clip.extract: dă exact unul dintre url și file');
    const rights = (job.input.rights as string | undefined)?.trim();
    if (!rights) throw new Error('clip.extract: lipsește rights (cine deține drepturile pe emisiune); lucrăm doar pe conținut pentru care avem drept');
    const preset = (job.input.preset as string | undefined) ?? CLIP_PRESETS.default;
    if (preset !== 'headline' && preset !== 'vertical') throw new Error('clip.extract: preset e headline sau vertical');
    const count = Math.max(CLIPPING.minMoments, Math.min(CLIPPING.maxMoments, Number(job.input.count) || CLIPPING.maxMoments));
    const dir = join(d.tmpDir, job.id);
    await mkdir(dir, { recursive: true });
    try {
      const src = url ? await downloadUrl(url, dir) : join(dir, 'episod.mp4');
      if (file) await d.montage.download(file, src);
      const p = await probe(src);
      if (!p.has_audio || !p.has_video || !p.width || !p.height) throw new Error('clip.extract: episodul trebuie să aibă imagine și sunet');
      const t0 = Date.now();
      const speech = await (d.transcribe ?? transcribeEpisode)(src, p.duration_s);
      log(`clip.extract ${job.id}: Whisper pe ${speech.device ?? '?'}, ${Math.round(p.duration_s)} s în ${Math.round((Date.now() - t0) / 1000)} s`);
      const words = speech.segments.flatMap((s) => s.words ?? []);
      if (words.length < 20) throw new Error('clip.extract: prea puțină vorbire în episod');
      const avoid = Array.isArray(job.input.avoid) ? (job.input.avoid as [number, number][]) : [];   // intervale deja tăiate din episod
      const ask = (n: number, skip: [number, number][]) => d.pick(transcriptForPrompt(speech.segments),
        { title: job.input.title as string | undefined, count: n, durationS: p.duration_s, format: job.input.format as string | undefined, avoid: skip });
      const picked = await ask(count, avoid);
      let moments = snapMoments(picked.moments, words, p.duration_s).filter((m) => !avoid.some(([a, b]) => m.start_s < b && m.end_s > a));
      if (moments.length < count) {                                     // Claude a dat mai puține: încă o cerere pentru rest, fără cele alese
        const taken = [...avoid, ...moments.map((m) => [m.start_s, m.end_s] as [number, number])];
        const more = await ask(count - moments.length, taken);
        picked.cost_usd += more.cost_usd; picked.moments.push(...more.moments);
        const extra = snapMoments(more.moments, words, p.duration_s).filter((m) => !taken.some(([a, b]) => m.start_s < b && m.end_s > a));
        moments = [...moments, ...extra].sort((a, b) => a.start_s - b.start_s).slice(0, count);
        log(`clip.extract ${job.id}: a doua cerere, ${extra.length} momente în plus`);
      }
      if (!moments.length) throw new Error(`clip.extract: niciun moment valid din ${picked.moments.length} propuse`);
      const out: Record<string, unknown>[] = [];
      for (const [i, m] of moments.entries()) {
        const dur = Math.round((m.end_s - m.start_s) * 1000) / 1000;
        const cut = join(dir, `moment-${i + 1}.mp4`);
        let headline = preset === 'headline';
        // vertical: crop pe cine vorbește în scenele cu doi oameni (CC3 regula 2), pe bucățile de vorbire ale momentului
        const segs = speech.segments.filter((s) => s.e > m.start_s && s.s < m.end_s)
          .map((s) => [Math.max(0, s.s - m.start_s), Math.min(dur, s.e - m.start_s)] as [number, number]);
        let plan = headline ? [] : await cropPlan(src, m.start_s, dur, p.width, p.height, { speaker: true, segs });   // Headline: imaginea întreagă
        let fallback: string | null = null;                                // CC3: de ce un moment 9:16 a trecut pe Headline
        if (!headline && plan.some((s) => s.split)) fallback = 'două fețe care nu încap în 9:16, vorbitorul nedecis';
        if (!headline && !fallback) {
          await cutVertical(src, m.start_s, dur, p.width, p.height, plan, cut);
          const missing = await (d.faceCheck ?? faceCheck)(cut, dur);    // QA pe tăietura finală
          if (missing && missing > CLIPPING.facelessMax) fallback = `${missing} eșantioane fără față întreagă`;
        }
        if (fallback) { headline = true; plan = []; log(`clip.extract ${job.id}: moment ${i + 1} trece pe Headline (${fallback})`); }
        if (headline) await cutLandscape(src, m.start_s, dur, CLIP_PRESETS.landscapeHeight, cut);
        if ((await stat(cut)).size > MAX_UPLOAD_BYTES) throw new Error(`moment ${i + 1}: fișierul depășește 50 MB`);
        const scriptId = await d.clips.createScript({
          kind: 'clipping', source_footage: true, label: CLIPPING.label, title: m.title, caption: m.caption, preset: headline ? 'headline' : preset,
          class: m.class ?? null, ...(fallback && { framing_fallback: fallback }), hooks: hooks(m), headlines: headlines(m),
          ...(headline && { layout: 'letterbox' }), hook: m.hook, headline: m.headline ?? null,
          ...(job.input.cta ? { cta: job.input.cta } : {}),
          source: { url: url ?? null, file: file ?? null, start_s: m.start_s, end_s: m.end_s, rights, job_id: job.id }, why: m.why,
          ...(job.input.format ? { format: job.input.format } : {}),
          shots: [{ index: 1, duration_s: dur, on_screen_text: headline ? (m.headline || m.hook) : m.hook }],
        });
        const path = `scripts/${scriptId}/shot-1-clip.mp4`;
        await d.montage.upload(path, cut, 'video/mp4');
        await d.clips.insertAsset({ script_id: scriptId, shot_index: 1, kind: 'video', url: path,
          meta: { source: 'clip.extract', start_s: m.start_s, end_s: m.end_s, crop: plan } });
        const jobs: string[] = [];
        for (const [k, [variant, style]] of Object.entries(headline ? CLIP_PRESETS.headlineVariants : CLIP_VARIANTS).entries()) {
          // CC4: fiecare variantă are alt text pe primul cadru: alt hook (9:16) sau alt titlu de sus (Headline);
          // o variantă Headline fără titlu propriu nu se mai face (ar fi identică cu prima)
          const alt = (headline ? headlines(m) : hooks(m))[k];
          if (headline && k > 0 && !alt) continue;
          const overrides = { subtitle_style: style, sfx: false, ...(k > 0 && alt ? { hook_text: alt } : {}) };
          jobs.push(await d.clips.enqueue('montage.render', scriptId, { script_id: scriptId, variant, overrides }));
        }
        out.push({ script_id: scriptId, title: m.title, hook: m.hook, preset: headline ? 'headline' : 'vertical', fallback, start_s: m.start_s, end_s: m.end_s, scenes: plan.length, speaker_steps: plan.filter((s) => 'speaker' in s && s.speaker).length, jobs });
        log(`clip.extract ${job.id}: moment ${i + 1}/${moments.length} „${m.title}” ${m.start_s}–${m.end_s} s, ${plan.length} scene`);
      }
      return { output: { duration_s: p.duration_s, whisper_device: speech.device, proposed: picked.moments.length, moments: out }, costUsd: picked.cost_usd };
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  };
}
