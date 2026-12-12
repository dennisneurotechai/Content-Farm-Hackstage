// Randează un timeline (docs/02-plan.md) într-un MP4 vertical cu FFmpeg.
// buildFfmpegArgs e pură (se testează fără FFmpeg); render o rulează.
// Imaginile cadrelor lipite (și cardul final), textele arse cu libass (ass.ts). Sunetul (M2d): vocea fiecărui cadru la nivelul ei și
// comprimată, așezată pe poziții (J-cut / L-cut); sub ea patul de ambient (room tone în buclă) și efectele sonore; muzica scade sub
// replici (ducking). Mixul se normalizează în două treceri (loudnorm) la SOUND.targetLufs, vârf SOUND.truePeakDb:
// trecerea 1 randează imaginea și mixul brut (MKV, PCM), trecerea 2 măsoară, trecerea 3 copiază imaginea și normalizează sunetul;
// la final vârful se măsoară pe fișierul codat (AAC îl poate urca) și, dacă trece de SOUND.truePeakDb, sunetul se recodează mai încet.
import { execFile } from 'node:child_process';
import { rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { ENCODE, FONTS_DIR, MUSIC_FADE_OUT_S, OUTPUT, SFX_FADE_S, SOUND } from './constants.ts';
import { fileURLToPath } from 'node:url';

/** Folderul cu fonturile proiectului (montage/assets/fonts), absolut. */
const FONTS_PATH = fileURLToPath(new URL(`../${FONTS_DIR}/`, import.meta.url));
import { buildAss } from './ass.ts';
import { measure } from './loudness.ts';
import { track, type Timeline } from './timeline.ts';

const run = promisify(execFile);

/** Formatul comun al tuturor pistelor audio înainte de concatenare și mixaj. */
const AFMT = `aresample=${OUTPUT.audioRate},aformat=sample_fmts=fltp:channel_layouts=stereo`;

/**
 * Argumentele FFmpeg pentru trecerea 1: imaginea finală și mixul încă nenormalizat, în outFile (MKV, sunet PCM).
 * local: calea de pe disc pentru fiecare src; assFile: fișierul ASS cu textele (lipsă = fără texte).
 */
export function buildFfmpegArgs(tl: Timeline, local: Record<string, string>, outFile: string, assFile?: string): string[] {
  const video = track(tl, 'video');
  const music = track(tl, 'music')[0];
  const path = (src: string) => { const p = local[src]; if (!p) throw new Error(`lipsește fișierul local pentru ${src}`); return p; };
  const args = ['-hide_banner', '-y', '-loglevel', 'error'];
  const f: string[] = [];
  const W = tl.width, H = tl.height;

  // Imaginile: fiecare adusă la 1080x1920, 30 fps, SAR 1, din in_s pe duration_s, apoi lipite (tăieturi simple)
  video.forEach((it, i) => {
    args.push('-i', path(it.src!));
    f.push(`[${i}:v]trim=start=${it.in_s ?? 0}:duration=${it.duration_s},setpts=PTS-STARTPTS,` +
      (tl.layout === 'letterbox'                                            // Headline: 16:9 întreg, centrat pe negru
        ? `scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:black,`
        : `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},`) + `setsar=1,fps=${tl.fps},format=yuv420p[v${i}]`);
  });
  f.push(`${video.map((_, i) => `[v${i}]`).join('')}concat=n=${video.length}:v=1:a=0[vc]`);

  // Sunetul cadrelor: fiecare la nivelul lui și comprimat, la poziția lui (J-cut / L-cut îl decalează față de imagine)
  const aud = video.map((it, i) => ({ it, i })).filter(({ it }) => it.audio);
  f.push(`anullsrc=r=${OUTPUT.audioRate}:cl=stereo,atrim=duration=${tl.duration_s},asplit=2[sil][sil2]`);
  const amb: string[] = [];                                             // patul de ambient și efectele, sub voce
  for (const { it, i } of aud) {
    const ms = Math.round((it.audio_start_s ?? it.start_s) * 1000);
    const bed = it.room_in_s !== undefined && it.room_duration_s && it.bed_duration_s;
    const srcA = bed ? `[asrc${i}]` : `[${i}:a]`;
    if (bed) f.push(`[${i}:a]asplit=2[asrc${i}][bsrc${i}]`);
    f.push(`${srcA}${AFMT},atrim=start=${it.audio_in_s ?? it.in_s ?? 0}:duration=${it.audio_duration_s ?? it.duration_s},` +
      `asetpts=PTS-STARTPTS,volume=${it.gain_db ?? 0}dB,${SOUND.compressor},adelay=${ms}:all=1[a${i}]`);
    if (bed) {
      // room tone-ul în buclă pe durata imaginii cadrului, cu intrare / ieșire scurte (fără clicuri)
      const d = it.bed_duration_s!, fade = SOUND.bedFadeS;
      f.push(`[bsrc${i}]${AFMT},atrim=start=${it.room_in_s}:duration=${it.room_duration_s},asetpts=PTS-STARTPTS,` +
        `aloop=loop=-1:size=${Math.round(it.room_duration_s! * OUTPUT.audioRate)},atrim=duration=${d},asetpts=PTS-STARTPTS,` +
        `afade=t=in:d=${fade},afade=t=out:st=${Math.max(0, d - fade)}:d=${fade},volume=${(it.gain_db ?? 0) + SOUND.bedGainDb}dB,` +
        `adelay=${Math.round(it.start_s * 1000)}:all=1[b${i}]`);
      amb.push(`[b${i}]`);
    }
  }
  f.push(aud.length
    ? `[sil]${aud.map(({ i }) => `[a${i}]`).join('')}amix=inputs=${aud.length + 1}:duration=first:normalize=0[ac]`
    : `[sil]anull[ac]`);

  // Efectele sonore (M3c): fiecare pe durata cadrului lui, în buclă dacă e mai scurt
  let n = video.length;
  for (const x of track(tl, 'sfx')) {
    if (!x.src) continue;
    const k = n++;
    args.push('-stream_loop', '-1', '-i', path(x.src));
    f.push(`[${k}:a]${AFMT},atrim=start=${x.in_s ?? 0}:duration=${x.duration_s},asetpts=PTS-STARTPTS,volume=${x.gain_db ?? 0}dB,` +
      `afade=t=in:d=${SFX_FADE_S},afade=t=out:st=${Math.max(0, x.duration_s - SFX_FADE_S)}:d=${SFX_FADE_S},adelay=${Math.round(x.start_s * 1000)}:all=1[x${k}]`);
    amb.push(`[x${k}]`);
  }
  // vocea și ambientul împreună; vocea singură comandă ducking-ul muzicii
  f.push(`[ac]asplit=2[voc][sc]`);
  f.push(amb.length ? `[sil2]${amb.join('')}amix=inputs=${amb.length + 1}:duration=first:normalize=0[amb]` : `[sil2]anull[amb]`);
  f.push(`[voc][amb]amix=inputs=2:duration=first:normalize=0[ab]`);

  // Muzica: din in_s, buclă dacă e mai scurtă, sub voce, cu fade la final și liniște înainte de smash
  let aOut = '[ab]';
  if (music?.src) {
    const m = n;
    args.push('-stream_loop', '-1', '-ss', String(music.in_s ?? 0), '-i', path(music.src));
    const fadeAt = Math.max(0, tl.duration_s - MUSIC_FADE_OUT_S);
    f.push(`[${m}:a]${AFMT},atrim=duration=${tl.duration_s},asetpts=PTS-STARTPTS,volume=${music.gain_db ?? 0}dB,` +
      `afade=t=out:st=${fadeAt}:d=${MUSIC_FADE_OUT_S}` +
      // liniștea dinaintea unui smash (timeline.ts): muzica tace exact în intervalele mute
      (music.mute ?? []).map(([a, b]) => `,volume=enable='between(t,${a},${b})':volume=0`).join('') + '[mus0]');
    f.push(`[mus0][sc]${SOUND.duck}[mus]`);                             // ducking: muzica scade sub replici
    f.push(`[ab][mus]amix=inputs=2:duration=first:normalize=0[amix]`);
    aOut = '[amix]';
  } else {
    f.push('[sc]anullsink');                                            // fără muzică, ramura de ducking nu are unde merge
  }

  // Textele (subtitrări, text pe ecran, eticheta AI), arse cu libass
  let vOut = '[vc]';
  if (assFile) {
    const esc = (x: string) => x.replace(/[\\':]/g, '\\$&');            // căile scăpate pentru filtergraph
    f.push(`[vc]ass='${esc(assFile)}':fontsdir='${esc(FONTS_PATH)}'[vt]`);   // fonturile proiectului (Inter Tight, Instrument Serif)
    vOut = '[vt]';
  }

  args.push('-filter_complex', f.join(';'), '-map', vOut, '-map', aOut,
    '-c:v', ENCODE.videoCodec, '-preset', ENCODE.preset, '-crf', String(ENCODE.crf),
    '-maxrate', ENCODE.maxrate, '-bufsize', ENCODE.bufsize, '-pix_fmt', 'yuv420p', '-r', String(tl.fps),
    '-c:a', 'pcm_s24le', '-ar', String(OUTPUT.audioRate),            // mixul brut, fără pierderi, pentru normalizare
    '-t', String(tl.duration_s), outFile);
  return args;
}

/** Ce măsoară loudnorm la prima trecere (print_format=json). */
export interface LoudnormMeasure { input_i: string; input_tp: string; input_lra: string; input_thresh: string; target_offset: string }

/**
 * Filtrul loudnorm la ținta din SOUND, cu măsurătoarea (trecerea 2) sau fără (trecerea de măsurare).
 * Cu măsurătoare: dacă vârfurile mixului, ridicate cu câștigul spre țintă, ar trece de vârful permis, întâi un limitator
 * le taie exact cât trebuie, la limiterRate (de 4× eșantionarea: prinde și vârfurile dintre eșantioane); așa loudnorm rămâne liniar (un singur câștig pe tot clipul), nu trece pe AGC (dynamic).
 */
export function loudnormFilter(m?: LoudnormMeasure): string {
  const tpTarget = SOUND.truePeakDb - SOUND.tpMarginDb;
  const base = `loudnorm=I=${SOUND.targetLufs}:TP=${tpTarget}:LRA=${SOUND.lra}`;
  if (!m) return `${base}:print_format=json`;
  const gain = SOUND.targetLufs - Number(m.input_i);
  let tp = Number(m.input_tp), pre = '';
  if (tp + gain > tpTarget) {
    tp = tpTarget - gain;                                                // vârful permis înainte de câștig
    pre = `aresample=${SOUND.limiterRate},alimiter=limit=${Math.max(SOUND.limiterMin, 10 ** (tp / 20)).toFixed(4)}:level=false:attack=${SOUND.limiterAttackMs}:release=${SOUND.limiterReleaseMs},`;
  }
  return `${pre}${base}:measured_I=${m.input_i}:measured_TP=${tp.toFixed(2)}:measured_LRA=${m.input_lra}:` +
    `measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true:print_format=summary,aresample=${OUTPUT.audioRate}`;
}

/** Ultimul obiect JSON din stderr-ul loudnorm. */
export function parseLoudnorm(stderr: string): LoudnormMeasure {
  const j = stderr.slice(stderr.lastIndexOf('{'), stderr.lastIndexOf('}') + 1);
  if (!j) throw new Error('loudnorm: lipsește măsurătoarea');
  return JSON.parse(j) as LoudnormMeasure;
}

/** Ce raportează randarea: cum a normalizat loudnorm (linear = câștig constant, dynamic = AGC) și cât s-a coborât pentru vârf. */
export interface RenderReport { normalization: string; peak_fix_db: number }

/** Randează timeline-ul în outFile (MP4, sunet normalizat); workDir ține fișierele auxiliare (texts.ass, mixul brut). */
export async function render(tl: Timeline, local: Record<string, string>, outFile: string, workDir: string): Promise<RenderReport> {
  const ass = buildAss(tl);
  const assFile = ass ? join(workDir, 'texts.ass') : undefined;
  if (assFile) await writeFile(assFile, ass!, 'utf8');
  const raw = join(workDir, 'raw.mkv');
  const big = { maxBuffer: 16 * 1024 * 1024 };
  await run('ffmpeg', buildFfmpegArgs(tl, local, raw, assFile), big);                          // 1: imaginea și mixul brut
  const { stderr } = await run('ffmpeg', ['-hide_banner', '-nostats', '-i', raw, '-vn', '-af', loudnormFilter(), '-f', 'null', '-'], big);   // 2: măsurarea
  const pass3 = await run('ffmpeg', ['-hide_banner', '-y', '-nostats', '-i', raw, '-map', '0:v', '-map', '0:a', '-c:v', 'copy',
    '-af', loudnormFilter(parseLoudnorm(stderr)), '-c:a', ENCODE.audioCodec, '-b:a', ENCODE.audioBitrate, '-ar', String(OUTPUT.audioRate),
    '-movflags', '+faststart', outFile], big);                                                  // 3: normalizat, imaginea copiată
  const normalization = (pass3.stderr.match(/Normalization Type:\s+(\w+)/)?.[1] ?? 'necunoscut').toLowerCase();
  // 4: vârful real pe fișierul codat; peste țintă = sunetul din mixul normalizat, coborât cu depășirea
  let down = 0;
  for (let pass = 0; pass < SOUND.tpFixPasses; pass++) {
    const tp = (await measure(outFile)).true_peak_dbtp;
    if (!(tp > SOUND.truePeakDb)) return { normalization, peak_fix_db: Math.round(down * 100) / 100 };
    down += tp - SOUND.truePeakDb + SOUND.tpFixExtraDb;
    const fixed = join(workDir, 'fixed.mp4');
    await run('ffmpeg', ['-hide_banner', '-y', '-loglevel', 'error', '-i', raw, '-map', '0:v', '-map', '0:a', '-c:v', 'copy',
      '-af', `${loudnormFilter(parseLoudnorm(stderr))},volume=${(-down).toFixed(2)}dB`, '-c:a', ENCODE.audioCodec, '-b:a', ENCODE.audioBitrate,
      '-ar', String(OUTPUT.audioRate), '-movflags', '+faststart', fixed], big);
    await rename(fixed, outFile);
  }
  return { normalization, peak_fix_db: Math.round(down * 100) / 100 };
}
