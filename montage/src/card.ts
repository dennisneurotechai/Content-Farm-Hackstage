// Fundalul cardului final (M2g): primul cadru al clipului, estompat și întunecat, ca un MP4 scurt fără sunet.
// Textul (cta.text) nu e ars aici: stă pe pista text a timeline-ului, ca să iasă la fel în MP4 și în exportul Premiere.
// Folosit de worker/src/handlers/montage-render.ts.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { END_CARD, OUTPUT } from './constants.ts';

const run = promisify(execFile);

/** Face cardul din frame-ul de la atS al fișierului shotFile, în outFile. */
export async function makeEndCard(shotFile: string, atS: number, outFile: string): Promise<void> {
  const { width: W, height: H, fps } = OUTPUT;
  await run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-ss', String(atS), '-i', shotFile, '-an',
    '-vf', `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},boxblur=${END_CARD.blur},eq=brightness=${END_CARD.brightness},` +
      `loop=loop=-1:size=1,fps=${fps},trim=duration=${END_CARD.durationS},setsar=1,format=yuv420p`,
    '-frames:v', String(Math.round(END_CARD.durationS * fps)), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', outFile]);
}
