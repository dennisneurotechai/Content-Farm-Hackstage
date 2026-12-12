// Analizele unui cadru video înainte de montaj: vorbirea (Whisper, M2e), fețele (YuNet, M2f), frame-urile arse (M2g),
// nivelul și room tone-ul (M2d). Rulează pe lab: py/analyze.py din mediul montage/.venv (bash montage/py/setup.sh), FFmpeg pentru restul.
// Fiecare analiză care cade e notată și sărită: montajul merge mai departe cu ce are (e drumul critic al demo-ului).
// Rezultatul se ține în cache pe disc, după id-ul asset-ului și ANALYSIS_VERSION (variantele și editările nu refac analizele).
// Folosit de worker/src/handlers/montage-render.ts.
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { ANALYSIS_VERSION, PY } from './constants.ts';
import { cleanRange, measureLowLuma } from './burn.ts';
import { analyzeShotAudio } from './shot-audio.ts';
import type { ShotAnalysis } from './timeline.ts';
import type { Speech } from './speech.ts';
import type { Face } from './placement.ts';

const run = promisify(execFile);
const ROOT = fileURLToPath(new URL('../', import.meta.url));            // montage/

/** Rulează o comandă din py/analyze.py și întoarce JSON-ul ei (timeoutMs: transcrierea unui episod întreg are nevoie de mai mult). */
export async function py<T>(cmd: string, file: string, start: number, dur: number, timeoutMs: number = PY.timeoutMs): Promise<T> {
  const python = join(ROOT, PY.python);
  if (!existsSync(python)) throw new Error('lipsește montage/.venv: rulează bash montage/py/setup.sh');
  const { stdout } = await run(python, ['-I', join(ROOT, PY.script), cmd, file, String(start), String(dur), PY.language],
    { timeout: timeoutMs, maxBuffer: 256 * 1024 * 1024, env: { ...process.env, HF_HUB_DISABLE_TELEMETRY: '1' } });
  return JSON.parse(stdout) as T;
}

/** Rezultatul analizei unui cadru: ce s-a aflat și ce n-a mers. */
export interface ShotAnalysisResult { analysis: ShotAnalysis; notes: string[] }

/**
 * Analizează fișierul unui cadru (durata știută din probe); cacheDir + key: citește / scrie rezultatul pe disc.
 * Notele (analizele căzute) nu se pun în cache, ca o analiză căzută să se reîncerce data viitoare.
 */
export async function analyzeShot(file: string, duration: number, cache?: { dir: string; key: string }, hasAudio = true): Promise<ShotAnalysisResult> {
  const cacheFile = cache && join(cache.dir, `${cache.key}-v${ANALYSIS_VERSION}.json`);
  if (cacheFile && existsSync(cacheFile)) return { analysis: JSON.parse(await readFile(cacheFile, 'utf8')) as ShotAnalysis, notes: [] };
  const analysis: ShotAnalysis = {}, notes: string[] = [];
  const attempt = async (what: string, fn: () => Promise<void>) => {
    try { await fn(); } catch (e) { notes.push(`${what}: ${(e as Error).message.split('\n')[0].slice(0, 200)}`); }
  };
  if (hasAudio) {
    await attempt('transcriere', async () => { analysis.speech = await py<Speech>('transcribe', file, 0, duration); });
    await attempt('sunet', async () => { analysis.audio = await analyzeShotAudio(file, 0, duration); });
  }
  await attempt('fețe', async () => { analysis.faces = (await py<{ faces: Face[] }>('faces', file, 0, duration)).faces; });
  await attempt('cadre arse', async () => {
    const ylow = await measureLowLuma(file);
    const clean = cleanRange(ylow, ylow.length / duration);
    if (clean) analysis.clean = clean;
  });
  if (cacheFile && !notes.length) { await mkdir(cache!.dir, { recursive: true }); await writeFile(cacheFile, JSON.stringify(analysis), 'utf8'); }
  return { analysis, notes };
}
