// Analiza piesei pentru montaj (M2c): beat-urile și drop-ul, fără drop_s dat de mână.
// analyzeSamples e pură (se testează pe semnal sintetic); analyzeMusic decodează fișierul cu FFmpeg.
// Folosit de worker/src/handlers/montage-render.ts; rezultatul intră în buildTimeline (timeline.ts).
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { MUSIC_ANALYSIS as A } from './constants.ts';

const run = promisify(execFile);

/** Ce aflăm despre o piesă: durata, beat-urile (secunde din piesă), drop-ul (dacă există unul clar). */
export interface MusicInfo { duration_s: number; bpm?: number; beats: number[]; drop_s?: number }

const r3 = (n: number) => Math.round(n * 1000) / 1000;
const mean = (a: Float64Array | number[], from: number, to: number) => {
  let s = 0, n = 0;
  for (let i = Math.max(0, from); i < Math.min(a.length, to); i++) { s += a[i]; n++; }
  return n ? s / n : 0;
};

/** Beat-urile și drop-ul dintr-un semnal mono (Float32, la `rate`). */
export function analyzeSamples(x: Float32Array, rate: number = A.rate): MusicInfo {
  const duration_s = x.length / rate;
  const frames = Math.floor((x.length - A.win) / A.hop) + 1;
  if (frames < 8) return { duration_s, beats: [] };
  // basul: filtru trece-jos de ordinul 1 la bassHz
  const a = Math.exp((-2 * Math.PI * A.bassHz) / rate);
  const low = new Float32Array(x.length);
  for (let i = 0, y = 0; i < x.length; i++) { y = (1 - a) * x[i] + a * y; low[i] = y; }
  // energia pe ferestre, în dB, pentru tot semnalul și pentru bas
  const eAll = new Float64Array(frames), eLow = new Float64Array(frames);
  for (let k = 0; k < frames; k++) {
    let s = 0, sl = 0;
    for (let i = k * A.hop; i < k * A.hop + A.win; i++) { s += x[i] * x[i]; sl += low[i] * low[i]; }
    eAll[k] = 10 * Math.log10(s / A.win + 1e-10); eLow[k] = 10 * Math.log10(sl / A.win + 1e-10);
  }
  // atacurile (onset): creșterile de energie, pe ambele benzi
  const onset = new Float64Array(frames);
  for (let k = 1; k < frames; k++) onset[k] = Math.max(0, eAll[k] - eAll[k - 1]) + Math.max(0, eLow[k] - eLow[k - 1]);
  const om = mean(onset, 0, frames);
  const oc = onset.map((v) => v - om);
  // tempo: autocorelația atacurilor, cu o preferință ușoară spre 120 BPM (evită dublarea sau înjumătățirea)
  const fps = rate / A.hop;
  const ac = (lag: number) => { let c = 0; for (let k = 0; k + lag < frames; k++) c += oc[k] * oc[k + lag]; return c / (frames - lag); };
  const lo = Math.floor((60 / A.bpmMax) * fps), hi = Math.ceil((60 / A.bpmMin) * fps);
  const acs = new Float64Array(hi + 2);
  for (let lag = Math.max(1, lo - 1); lag <= hi + 1; lag++) acs[lag] = ac(lag);
  let bestLag = 0, bestScore = -Infinity;
  for (let lag = lo; lag <= hi; lag++) {
    const score = acs[lag] * Math.exp(-0.5 * Math.log2((60 * fps) / lag / 120) ** 2);
    if (score > bestScore) { bestScore = score; bestLag = lag; }
  }
  if (!bestLag || bestScore <= 0) return { duration_s, beats: [] };
  // perioada fracționară: vârful parabolei prin cele trei valori din jurul celui mai bun lag
  const [y0, y1, y2] = [acs[bestLag - 1], acs[bestLag], acs[bestLag + 1]];
  const den = y0 - 2 * y1 + y2;
  const period = bestLag + (den < 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (y0 - y2)) / den)) : 0);
  // faza: decalajul la care atacurile cad cel mai des pe grila de beat-uri
  let bestPhase = 0, bestSum = -Infinity;
  for (let ph = 0; ph < period; ph++) {
    let s = 0;
    for (let k = ph; k < frames; k += period) s += onset[Math.round(k)] ?? 0;
    if (s > bestSum) { bestSum = s; bestPhase = ph; }
  }
  // fiecare beat al grilei, lipit de cel mai puternic atac din jur (±15% din perioadă): grila nu derivă pe piese lungi
  const reach = Math.max(1, Math.round(period * 0.15));
  const beats: number[] = [];
  for (let g = bestPhase; g < frames; g += period) {
    const c = Math.round(g);
    let k = c;
    for (let j = c - reach; j <= c + reach; j++) if (j > 0 && j < frames && onset[j] > onset[k]) k = j;
    beats.push(r3((k * A.hop + A.win) / rate));                        // atacul intră în fereastra k la capătul ei
  }
  // drop-ul: beat-ul după care energia crește cel mai mult (basul cântărește dublu)
  const w = Math.round(A.dropWindowS * fps);
  let drop: number | undefined, dropScore: number = A.minDropDb;
  for (const b of beats) {
    const k = Math.round((b * rate - A.win) / A.hop);
    if (k < w || k + w > frames) continue;                           // doar cu ferestre întregi, înainte și după
    const s = (mean(eLow, k, k + w) - mean(eLow, k - w, k)) + 0.5 * (mean(eAll, k, k + w) - mean(eAll, k - w, k));
    if (s > dropScore) { dropScore = s; drop = b; }
  }
  return { duration_s: r3(duration_s), bpm: Math.round(((60 * fps) / period) * 10) / 10, beats, ...(drop !== undefined && { drop_s: drop }) };
}

/** Decodează piesa (mono, MUSIC_ANALYSIS.rate) și o analizează. */
export async function analyzeMusic(file: string): Promise<MusicInfo> {
  const { stdout } = await run('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(A.rate), '-f', 'f32le', '-'],
    { encoding: 'buffer', maxBuffer: 256 * 1024 * 1024 });
  const buf = stdout as unknown as Buffer;
  const x = new Float32Array(buf.buffer, buf.byteOffset, Math.floor(buf.byteLength / 4));
  return analyzeSamples(new Float32Array(x), A.rate);
}
