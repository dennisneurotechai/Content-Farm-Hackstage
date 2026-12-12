// Cadrele arse de flare sau de lanternă (M2g): găsește bucata curată a unui video.
// cleanRange e pură (se testează pe șiruri de valori); measureLowLuma rulează FFmpeg (signalstats, YLOW pe fiecare frame).
// Folosit de analysis.ts; rezultatul ajunge în buildTimeline ca ShotAnalysis.clean.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { BURN } from './constants.ts';

const run = promisify(execFile);

/** Frame-urile arse: YLOW peste ratio × mediană și peste mediană + minRise. */
export function burntFrames(ylow: number[]): boolean[] {
  if (!ylow.length) return [];
  const sorted = [...ylow].sort((a, b) => a - b);
  const med = sorted[Math.floor(sorted.length / 2)];
  return ylow.map((y) => y > med * BURN.ratio && y > med + BURN.minRise);
}

/**
 * Cea mai lungă bucată fără frame-uri arse, ca [început, sfârșit) în secunde; undefined dacă nu e niciun frame ars
 * (tot fișierul e curat) sau dacă nu rămâne nimic.
 */
export function cleanRange(ylow: number[], fps: number): [number, number] | undefined {
  const burnt = burntFrames(ylow);
  if (!burnt.some(Boolean)) return undefined;
  let best: [number, number] | undefined, start = -1;
  for (let i = 0; i <= burnt.length; i++) {
    if (i < burnt.length && !burnt[i]) { if (start < 0) start = i; continue; }
    if (start >= 0 && (!best || i - start > best[1] - best[0])) best = [start, i];
    start = -1;
  }
  return best && [Math.round((best[0] / fps) * 1000) / 1000, Math.round((best[1] / fps) * 1000) / 1000];
}

/** YLOW (percentila de jos a luminanței) pe fiecare frame, pe o imagine micșorată (rapid). */
export async function measureLowLuma(file: string): Promise<number[]> {
  const { stderr } = await run('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-an',
    '-vf', `scale=${BURN.probeWidth}:${BURN.probeHeight},signalstats,metadata=print:key=lavfi.signalstats.YLOW`, '-f', 'null', '-'],
    { maxBuffer: 64 * 1024 * 1024 });
  return [...stderr.matchAll(/YLOW=([\d.]+)/g)].map((m) => Number(m[1]));
}
