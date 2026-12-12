// Clipping din emisiuni (K1), partea cu fișiere: descărcarea episodului (yt-dlp din montage/.venv), transcrierea întreagă
// (Whisper prin py/analyze.py), tăieturile de scenă (FFmpeg scene) și tăierea unui moment în 9:16, cu un cadraj fix pe scenă
// centrat pe fața cea mai mare (YuNet). Folosit de worker/src/handlers/clip-extract.ts. Atinge doar fișiere locale.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLIPPING, ENCODE, OUTPUT } from './constants.ts';
import { py } from './analysis.ts';
import { cropExpr, cropX, facelessSamples, facesSplit, parseSceneCuts, scenes } from './clipping.ts';
import type { Face } from './placement.ts';
import type { Speech } from './speech.ts';

const run = promisify(execFile);
const ROOT = fileURLToPath(new URL('../', import.meta.url));            // montage/

/**
 * Argumentele yt-dlp: un singur video (fără playlist), runtime-ul JS cerut de YouTube (Node-ul care rulează workerul),
 * cel mult CLIPPING.maxHeight, H.264 de preferat (se decodează repede la tăiere), totul într-un mp4 „episod.*” în dir.
 */
export function ytDlpArgs(url: string, dir: string, node: string = process.execPath): string[] {
  const h = CLIPPING.maxHeight;
  const format = `bv*[height<=${h}][vcodec^=avc1]+ba[ext=m4a]/bv*[height<=${h}][ext=mp4]+ba[ext=m4a]/b[height<=${h}][ext=mp4]/bv*[height<=${h}]+ba/b`;
  return ['--no-playlist', '--no-progress', '--js-runtimes', `node:${node}`, '-f', format,
    '--merge-output-format', 'mp4', '-o', join(dir, 'episod.%(ext)s'), '--', url];
}

/** Descarcă un URL (YouTube etc.) cu yt-dlp, cel mult maxHeight, H.264 de preferat (se decodează repede la tăiere); întoarce calea fișierului. */
export async function downloadUrl(url: string, dir: string): Promise<string> {
  const bin = join(ROOT, '.venv/bin/yt-dlp');
  if (!existsSync(bin)) throw new Error('lipsește yt-dlp în montage/.venv: rulează bash montage/py/setup.sh');
  await run(bin, ytDlpArgs(url, dir), { timeout: CLIPPING.transcribeTimeoutMs, maxBuffer: 64 * 1024 * 1024 });
  const f = readdirSync(dir).find((x) => x.startsWith('episod.') && !x.endsWith('.part'));
  if (!f) throw new Error(`yt-dlp n-a produs niciun fișier pentru ${url}`);
  return join(dir, f);
}

/** Transcrierea episodului întreg, cu timpi pe cuvânt (device: cuda sau cpu, pentru log). */
export async function transcribeEpisode(file: string, duration: number): Promise<Speech & { device?: string }> {
  return py<Speech & { device?: string }>('transcribe', file, 0, duration, CLIPPING.transcribeTimeoutMs);
}

/** Tăieturile de scenă dintr-o bucată a episodului, relativ la start. */
export async function sceneCuts(file: string, start: number, dur: number): Promise<number[]> {
  const { stderr } = await run('ffmpeg', ['-hide_banner', '-nostats', '-ss', String(start), '-t', String(dur), '-i', file,
    '-vf', `scale=320:-2,select='gt(scene\\,${CLIPPING.sceneThreshold})',showinfo`, '-an', '-f', 'null', '-'], { maxBuffer: 64 * 1024 * 1024 });
  return parseSceneCuts(stderr);
}

/** Planul de cadraj pe scene: pentru fiecare scenă, x-ul colțului din stânga (fețele găsite cu YuNet în scena aceea). */
export async function cropPlan(file: string, start: number, dur: number, w: number, h: number): Promise<{ start: number; x: number; faces: number; split: boolean }[]> {
  const plan: { start: number; x: number; faces: number; split: boolean }[] = [];
  for (const [a, b] of scenes(await sceneCuts(file, start, dur), dur)) {
    let faces: Face[] = [];
    try { faces = (await py<{ faces: Face[] }>('faces', file, start + a, b - a)).faces; } catch { /* fără fețe: centrul */ }
    plan.push({ start: a, x: cropX(faces, w, h), faces: faces.length, split: facesSplit(faces, w, h) });   // split: CC3 regula 1
  }
  return plan;
}

/**
 * CC3 regula 3, QA pe tăietura 9:16 gata făcută: câte eșantioane (YuNet, numărul vine din analyze.py) n-au nicio față întreagă.
 * Detectorul căzut întoarce null: atunci nu decidem nimic pe ghicite.
 */
export async function faceCheck(file: string, dur: number): Promise<number | null> {
  try {
    const r = await py<{ faces: Face[]; samples: number }>('faces', file, 0, dur);
    return facelessSamples(r.faces, r.samples);
  } catch { return null; }
}

/** Taie momentul [start, start+dur] în 9:16 la mărimea de ieșire, cu cadrajul din plan; audio AAC. */
export async function cutVertical(file: string, start: number, dur: number, w: number, h: number,
  plan: { start: number; x: number }[], out: string): Promise<void> {
  const cw = Math.min(w, Math.round((h * 9) / 16)) & ~1;                  // lățime pară pentru x264
  const vf = `crop=${cw}:${h}:x='${cropExpr(plan)}':y=0,scale=${OUTPUT.width}:${OUTPUT.height}:flags=lanczos,setsar=1,fps=${OUTPUT.fps}`;
  await run('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-ss', String(start), '-t', String(dur), '-i', file, '-vf', vf,
    '-c:v', ENCODE.videoCodec, '-preset', ENCODE.preset, '-crf', String(ENCODE.crf), '-maxrate', CLIPPING.cutMaxrate, '-bufsize', ENCODE.bufsize,
    '-pix_fmt', 'yuv420p', '-c:a', ENCODE.audioCodec, '-b:a', ENCODE.audioBitrate, '-movflags', '+faststart', out], { maxBuffer: 16 * 1024 * 1024 });
}

/** Taie momentul păstrând imaginea 16:9 (presetul Headline: montajul o pune pe negru), la înălțimea height; audio AAC. */
export async function cutLandscape(file: string, start: number, dur: number, height: number, out: string): Promise<void> {
  await run('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-ss', String(start), '-t', String(dur), '-i', file,
    '-vf', `scale=-2:${height}:flags=lanczos,setsar=1,fps=${OUTPUT.fps}`,
    '-c:v', ENCODE.videoCodec, '-preset', ENCODE.preset, '-crf', String(ENCODE.crf), '-maxrate', CLIPPING.cutMaxrate, '-bufsize', ENCODE.bufsize,
    '-pix_fmt', 'yuv420p', '-c:a', ENCODE.audioCodec, '-b:a', ENCODE.audioBitrate, '-movflags', '+faststart', out], { maxBuffer: 16 * 1024 * 1024 });
}
