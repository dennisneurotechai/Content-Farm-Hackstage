// Randează un timeline (docs/02-plan.md) într-un MP4 vertical cu FFmpeg.
// buildFfmpegArgs e pură (se testează fără FFmpeg); render o rulează.
// Imaginile cadrelor lipite, sunetul lor nativ așezat pe poziții (J-cut / L-cut), muzica sub el, apoi textele (subtitrări, text pe ecran,
// eticheta AI) arse în imagine dintr-un fișier ASS (ass.ts).
import { execFile } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { ENCODE, MUSIC_FADE_OUT_S, OUTPUT } from './constants.ts';
import { buildAss } from './ass.ts';
import { track, type Timeline } from './timeline.ts';

const run = promisify(execFile);

/** Formatul comun al tuturor pistelor audio înainte de concatenare și mixaj. */
const AFMT = `aresample=${OUTPUT.audioRate},aformat=sample_fmts=fltp:channel_layouts=stereo`;

/**
 * Argumentele FFmpeg pentru timeline.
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
      `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1,fps=${tl.fps},format=yuv420p[v${i}]`);
  });
  f.push(`${video.map((_, i) => `[v${i}]`).join('')}concat=n=${video.length}:v=1:a=0[vc]`);

  // Sunetul cadrelor: fiecare la poziția lui (J-cut / L-cut îl decalează față de imagine), peste o liniște de lungimea clipului
  const aud = video.map((it, i) => ({ it, i })).filter(({ it }) => it.audio);
  f.push(`anullsrc=r=${OUTPUT.audioRate}:cl=stereo,atrim=duration=${tl.duration_s}[sil]`);
  for (const { it, i } of aud) {
    const ms = Math.round((it.audio_start_s ?? it.start_s) * 1000);
    f.push(`[${i}:a]${AFMT},atrim=start=${it.audio_in_s ?? it.in_s ?? 0}:duration=${it.audio_duration_s ?? it.duration_s},` +
      `asetpts=PTS-STARTPTS,adelay=${ms}:all=1[a${i}]`);
  }
  f.push(aud.length
    ? `[sil]${aud.map(({ i }) => `[a${i}]`).join('')}amix=inputs=${aud.length + 1}:duration=first:normalize=0[ac]`
    : `[sil]anull[ac]`);

  // Muzica: din in_s, buclă dacă e mai scurtă, sub voce, cu fade la final și liniște înainte de smash
  let aOut = '[ac]';
  if (music?.src) {
    const m = video.length;
    args.push('-stream_loop', '-1', '-ss', String(music.in_s ?? 0), '-i', path(music.src));
    const fadeAt = Math.max(0, tl.duration_s - MUSIC_FADE_OUT_S);
    f.push(`[${m}:a]${AFMT},atrim=duration=${tl.duration_s},asetpts=PTS-STARTPTS,volume=${music.gain_db ?? 0}dB,` +
      `afade=t=out:st=${fadeAt}:d=${MUSIC_FADE_OUT_S}` +
      // liniștea dinaintea unui smash (timeline.ts): muzica tace exact în intervalele mute
      (music.mute ?? []).map(([a, b]) => `,volume=enable='between(t,${a},${b})':volume=0`).join('') + '[mus]');
    f.push(`[ac][mus]amix=inputs=2:duration=first:normalize=0[amix]`);
    aOut = '[amix]';
  }

  // Textele (subtitrări, text pe ecran, eticheta AI), arse cu libass
  let vOut = '[vc]';
  if (assFile) {
    f.push(`[vc]ass='${assFile.replace(/[\\':]/g, '\\$&')}'[vt]`);   // calea scăpată pentru filtergraph
    vOut = '[vt]';
  }

  args.push('-filter_complex', f.join(';'), '-map', vOut, '-map', aOut,
    '-c:v', ENCODE.videoCodec, '-preset', ENCODE.preset, '-crf', String(ENCODE.crf),
    '-maxrate', ENCODE.maxrate, '-bufsize', ENCODE.bufsize, '-pix_fmt', 'yuv420p', '-r', String(tl.fps),
    '-c:a', ENCODE.audioCodec, '-b:a', ENCODE.audioBitrate, '-ar', String(OUTPUT.audioRate),
    '-t', String(tl.duration_s), '-movflags', '+faststart', outFile);
  return args;
}

/** Randează timeline-ul în outFile; workDir ține fișierele auxiliare (texts.ass). */
export async function render(tl: Timeline, local: Record<string, string>, outFile: string, workDir: string): Promise<void> {
  const ass = buildAss(tl);
  const assFile = ass ? join(workDir, 'texts.ass') : undefined;
  if (assFile) await writeFile(assFile, ass!, 'utf8');
  await run('ffmpeg', buildFfmpegArgs(tl, local, outFile, assFile), { maxBuffer: 16 * 1024 * 1024 });
}
