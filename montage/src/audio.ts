// Decodarea sunetului cu FFmpeg în eșantioane mono Float32, comună analizelor (music.ts, shot-audio.ts).
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);

/** Sunetul fișierului, mono, la `rate`; opțional doar intervalul [start, start+duration). Gol dacă fișierul n-are sunet. */
export async function decodeMono(file: string, rate: number, start?: number, duration?: number): Promise<Float32Array> {
  const range = start !== undefined ? ['-ss', String(start), '-t', String(duration)] : [];
  const { stdout } = await run('ffmpeg', ['-v', 'error', ...range, '-i', file, '-vn', '-ac', '1', '-ar', String(rate), '-f', 'f32le', '-'],
    { encoding: 'buffer', maxBuffer: 256 * 1024 * 1024 });
  const buf = stdout as unknown as Buffer;
  return new Float32Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + Math.floor(buf.byteLength / 4) * 4));
}
