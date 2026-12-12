// Randează un timeline (docs/02-plan.md) într-un MP4 vertical cu FFmpeg.
// buildFfmpegArgs e pură (se testează fără FFmpeg); render o rulează.
// Acum: cadrele video cu sunetul lor nativ, muzica sub ele, eticheta AI.
// Subtitrările și textul pe ecran din timeline se randează în pasul B3 (14:00–18:00).
import { execFile } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { AI_LABEL, ENCODE, MUSIC_FADE_OUT_S, OUTPUT } from './constants.ts';
import { track, type Timeline } from './timeline.ts';

const run = promisify(execFile);

/** Formatul comun al tuturor pistelor audio înainte de concatenare și mixaj. */
const AFMT = `aresample=${OUTPUT.audioRate},aformat=sample_fmts=fltp:channel_layouts=stereo`;

/**
 * Argumentele FFmpeg pentru timeline.
 * local: calea de pe disc pentru fiecare src; labelFile: fișierul cu textul etichetei AI
 * (drawtext citește din fișier, ca diacriticele și semnele să nu ceară escape).
 */
export function buildFfmpegArgs(tl: Timeline, local: Record<string, string>, outFile: string, labelFile?: string): string[] {
  const video = track(tl, 'video');
  const music = track(tl, 'music')[0];
  const path = (src: string) => { const p = local[src]; if (!p) throw new Error(`lipsește fișierul local pentru ${src}`); return p; };
  const args = ['-hide_banner', '-y', '-loglevel', 'error'];
  const f: string[] = [];
  const W = tl.width, H = tl.height;

  // Cadrele: fiecare adus la 1080x1920, 30 fps, SAR 1; audio la 48 kHz stereo sau liniște dacă lipsește
  video.forEach((it, i) => {
    args.push('-ss', String(it.in_s ?? 0), '-t', String(it.duration_s), '-i', path(it.src!));
    f.push(`[${i}:v]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1,fps=${tl.fps},format=yuv420p,` +
      `trim=duration=${it.duration_s},setpts=PTS-STARTPTS[v${i}]`);
    f.push(it.audio
      ? `[${i}:a]${AFMT},apad,atrim=duration=${it.duration_s},asetpts=PTS-STARTPTS[a${i}]`
      : `anullsrc=r=${OUTPUT.audioRate}:cl=stereo,atrim=duration=${it.duration_s}[a${i}]`);
  });
  f.push(`${video.map((_, i) => `[v${i}][a${i}]`).join('')}concat=n=${video.length}:v=1:a=1[vc][ac]`);

  // Muzica: din in_s, buclă dacă e mai scurtă, sub voce, cu fade la final
  let aOut = '[ac]';
  if (music?.src) {
    const m = video.length;
    args.push('-stream_loop', '-1', '-ss', String(music.in_s ?? 0), '-i', path(music.src));
    const fadeAt = Math.max(0, tl.duration_s - MUSIC_FADE_OUT_S);
    f.push(`[${m}:a]${AFMT},atrim=duration=${tl.duration_s},asetpts=PTS-STARTPTS,volume=${music.gain_db ?? 0}dB,` +
      `afade=t=out:st=${fadeAt}:d=${MUSIC_FADE_OUT_S}[mus]`);
    f.push(`[ac][mus]amix=inputs=2:duration=first:normalize=0[amix]`);
    aOut = '[amix]';
  }

  // Eticheta AI în colțul din dreapta sus, pe tot clipul
  let vOut = '[vc]';
  if (labelFile && track(tl, 'label').length) {
    f.push(`[vc]drawtext=font='${AI_LABEL.font}':textfile='${labelFile}':fontsize=${AI_LABEL.size}:fontcolor=white:` +
      `box=1:boxcolor=black@0.45:boxborderw=14:x=w-tw-${AI_LABEL.margin}:y=${AI_LABEL.margin + 40}[vl]`);
    vOut = '[vl]';
  }

  args.push('-filter_complex', f.join(';'), '-map', vOut, '-map', aOut,
    '-c:v', ENCODE.videoCodec, '-preset', ENCODE.preset, '-crf', String(ENCODE.crf),
    '-maxrate', ENCODE.maxrate, '-bufsize', ENCODE.bufsize, '-pix_fmt', 'yuv420p', '-r', String(tl.fps),
    '-c:a', ENCODE.audioCodec, '-b:a', ENCODE.audioBitrate, '-ar', String(OUTPUT.audioRate),
    '-t', String(tl.duration_s), '-movflags', '+faststart', outFile);
  return args;
}

/** Randează timeline-ul în outFile; workDir ține fișierele auxiliare (eticheta). */
export async function render(tl: Timeline, local: Record<string, string>, outFile: string, workDir: string): Promise<void> {
  const labelFile = join(workDir, 'label.txt');
  await writeFile(labelFile, track(tl, 'label')[0]?.text ?? AI_LABEL.text, 'utf8');
  await run('ffmpeg', buildFfmpegArgs(tl, local, outFile, labelFile), { maxBuffer: 16 * 1024 * 1024 });
}
