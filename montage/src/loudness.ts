// Măsurarea sunetului unui clip (M2d): loudness integrat (LUFS), vârful real (dBTP) și loudness-ul pe bucăți (cadre).
// Rulează FFmpeg cu filtrul ebur128; parseEbur128 e pură (se testează pe textul FFmpeg).
// Folosit de worker/scripts/measure-clip.ts și de testul de randare (criteriul „gata” al lui M2d e numeric).
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);

export interface Loudness { integrated_lufs: number; true_peak_dbtp: number }
export interface SegmentLoudness { start_s: number; duration_s: number; lufs: number }

/** Citește „I: -23.2 LUFS” și „Peak: -1.0 dBFS” din rezumatul ebur128 (stderr FFmpeg). */
export function parseEbur128(stderr: string): Loudness {
  const summary = stderr.slice(stderr.lastIndexOf('Summary:'));
  const i = summary.match(/I:\s+(-?[\d.]+|-inf)\s+LUFS/), p = summary.match(/Peak:\s+(-?[\d.]+|-inf)\s+dBFS/);
  if (!i) throw new Error('ebur128: lipsește loudness-ul integrat');
  const num = (s: string) => (s === '-inf' ? -Infinity : Number(s));
  return { integrated_lufs: num(i[1]), true_peak_dbtp: p ? num(p[1]) : NaN };
}

/** Loudness-ul unui fișier, opțional doar pe intervalul [start, start+duration). */
export async function measure(file: string, start?: number, duration?: number): Promise<Loudness> {
  const range = start !== undefined ? ['-ss', String(start), '-t', String(duration)] : [];
  const { stderr } = await run('ffmpeg', ['-hide_banner', '-nostats', ...range, '-i', file, '-vn', '-af', 'ebur128=peak=true', '-f', 'null', '-'],
    { maxBuffer: 64 * 1024 * 1024 });
  return parseEbur128(stderr);
}

/** Loudness-ul fiecărei bucăți (ex. cadrele din timeline). */
export async function measureSegments(file: string, segments: { start_s: number; duration_s: number }[]): Promise<SegmentLoudness[]> {
  const out: SegmentLoudness[] = [];
  for (const s of segments) out.push({ ...s, lufs: (await measure(file, s.start_s, s.duration_s)).integrated_lufs });
  return out;
}
