// Posterul unui clip: cadrul de copertă ca WebP mic, urcat lângă MP4 în bucket-ul media.
// Folosit de montage-render (la fiecare clip randat) și de scripts/postere.ts (completarea clipurilor vechi).
// Atinge: ffmpeg local, storage-ul Supabase (prin funcția de urcare primită).
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { POSTER } from './constants.js';

const run = promisify(execFile);

/** Calea posterului pentru un MP4: același drum, cu POSTER.suffix în loc de `.mp4` (păstrează ?query și #fragment). */
export function posterPath(videoPath: string): string {
  const m = videoPath.match(/^([^?#]*?)\.mp4([?#].*)?$/i);
  if (!m) throw new Error(`nu e un .mp4: ${videoPath}`);
  return `${m[1]}${POSTER.suffix}${m[2] ?? ''}`;
}

/**
 * Scoate cadrul de la POSTER.atS din `input` (fișier local sau URL HTTP; ffmpeg citește doar începutul, prin range)
 * și îl scrie ca WebP de POSTER.width pixeli lățime în `out`. Clip mai scurt decât atS → primul cadru.
 */
export async function makePoster(input: string, out: string): Promise<void> {
  const args = (ss: number) => ['-hide_banner', '-loglevel', 'error', '-y',
    '-ss', String(ss), '-i', input,                                   // -ss înainte de -i: căutare rapidă, fără decodarea a tot
    '-frames:v', '1', '-vf', `scale=${POSTER.width}:-2`,              // un cadru, lățimea fixă, înălțimea pară, proporțional
    '-c:v', 'libwebp', '-quality', String(POSTER.quality), out];
  await run('ffmpeg', args(POSTER.atS));
  const { stdout } = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=size', '-of', 'csv=p=0', out]).catch(() => ({ stdout: '' }));
  if (!Number(stdout.trim())) await run('ffmpeg', args(0));          // clip prea scurt: niciun cadru la atS, luăm primul
}
