// Citește cu ffprobe durata și pistele unui fișier media de pe disc.
// Folosit de handlerul montage.render înainte de buildTimeline.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);

export interface Probe { duration_s: number; has_audio: boolean; has_video: boolean; width?: number; height?: number }

/** ffprobe pe un fișier local; aruncă dacă fișierul nu e media validă. */
export async function probe(file: string): Promise<Probe> {
  const { stdout } = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type,width,height',
    '-of', 'json', file]);
  const j = JSON.parse(stdout) as { format?: { duration?: string }; streams?: { codec_type: string; width?: number; height?: number }[] };
  const streams = j.streams ?? [];
  const v = streams.find((s) => s.codec_type === 'video');
  const duration = Number(j.format?.duration);
  if (!Number.isFinite(duration) || duration <= 0) throw new Error(`durată necunoscută: ${file}`);
  return { duration_s: duration, has_audio: streams.some((s) => s.codec_type === 'audio'), has_video: !!v, width: v?.width, height: v?.height };
}
