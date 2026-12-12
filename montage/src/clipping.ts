// Clipping din emisiuni (K1), partea pură: transcrierea pregătită pentru Claude, momentele alese potrivite pe cuvinte
// (15–60 s, fără suprapuneri), planul de reîncadrare 9:16 (un cadraj fix pe scenă, pe fața cea mai mare) și expresia FFmpeg.
// Folosit de worker/src/handlers/clip-extract.ts și clip-cut.ts; ffmpeg-ul e în clip-cut.ts din montage/src.
import { CLIPPING } from './constants.ts';
import type { Face } from './placement.ts';
import type { Segment, Word } from './speech.ts';

/** Un moment propus de Claude (timpi în episod) și ce ajunge în storyboard. */
export interface Moment { start_s: number; end_s: number; title: string; hook: string; hooks?: string[]; headlines?: string[]; caption?: string; why?: string;
  headline?: string;                                                     // titlul presetului Headline, cu *cuvântul-cheie* între stele
  class?: string }                                                       // amuzant / tensiune / citat / revelație / reacție

const r3 = (n: number) => Math.round(n * 1000) / 1000;

/** Transcrierea ca text compact pentru prompt: „[123.4] replica” pe rând, tăiată la maxPromptChars. */
export function transcriptForPrompt(segments: Segment[]): string {
  let out = '';
  for (const s of segments) {
    const line = `[${s.s.toFixed(1)}] ${s.text.trim()}\n`;
    if (out.length + line.length > CLIPPING.maxPromptChars) break;
    out += line;
  }
  return out;
}

/**
 * Momentele lui Claude, verificate în cod: începutul pe primul cuvânt de la start_s încolo (sau puțin înainte),
 * sfârșitul pe finalul ultimului cuvânt până la end_s; lungimea între minS și maxS; fără suprapuneri; cel mult maxMoments.
 * Momentele care nu pot fi reparate se aruncă.
 */
export function snapMoments(moments: Moment[], words: Word[], duration: number): Moment[] {
  const out: Moment[] = [];
  const sorted = [...words].sort((a, b) => a.s - b.s);
  for (const m of moments) {
    if (!(m.end_s > m.start_s)) continue;
    // începutul: cuvântul care conține start_s sau primul de după
    const first = sorted.find((w) => w.e > m.start_s);
    if (!first) continue;
    let start = first.s;
    // sfârșitul: ultimul cuvânt care începe înainte de end_s, cu lungimea între limite
    let last = [...sorted].reverse().find((w) => w.s < m.end_s && w.e - start <= CLIPPING.maxS);
    if (!last) continue;
    if (last.e - start < CLIPPING.minS) {                                // prea scurt: întins pe cuvintele următoare
      last = sorted.find((w) => w.e - start >= CLIPPING.minS && w.e - start <= CLIPPING.maxS) ?? last;
    }
    let end = Math.min(duration, last.e + 0.25);                         // o clipă după ultimul cuvânt
    start = Math.max(0, start - 0.15);
    if (end - start < CLIPPING.minS || end - start > CLIPPING.maxS + 0.5) continue;
    if (out.some((o) => start < o.end_s && end > o.start_s)) continue;   // se suprapune cu unul păstrat
    out.push({ ...m, start_s: r3(start), end_s: r3(end) });
    if (out.length >= CLIPPING.maxMoments) break;
  }
  return out.sort((a, b) => a.start_s - b.start_s);
}

/** Cuvintele unui moment, mutate pe axa clipului (0 = începutul momentului). */
export function wordsIn(words: Word[], start: number, end: number): Word[] {
  return words.filter((w) => w.s >= start - 0.05 && w.e <= end + 0.05).map((w) => ({ w: w.w, s: r3(Math.max(0, w.s - start)), e: r3(Math.min(end, w.e) - start) }));
}

/** Tăieturile de scenă din ieșirea FFmpeg (select='gt(scene,…)',showinfo): timpii pts_time, relativi la bucată. */
export function parseSceneCuts(stderr: string): number[] {
  return [...stderr.matchAll(/pts_time:([\d.]+)/g)].map((m) => Number(m[1]));
}

/** Scenele unei bucăți de durată dur: intervale între tăieturi, cele sub minSceneS lipite de vecina lor. */
export function scenes(cuts: number[], dur: number): [number, number][] {
  const pts = [0, ...cuts.filter((c) => c > CLIPPING.minSceneS && c < dur - CLIPPING.minSceneS).sort((a, b) => a - b), dur];
  const out: [number, number][] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    if (out.length && pts[i + 1] - pts[i] < CLIPPING.minSceneS) { out[out.length - 1][1] = pts[i + 1]; continue; }
    out.push([pts[i], pts[i + 1]]);
  }
  return out;
}

/**
 * Cadrajul 9:16 al unei scene: x-ul colțului din stânga. Pe fiecare eșantion, centrul grupului de fețe principale dacă încap
 * toate în lățimea 9:16 (doi oameni apropiați intră amândoi întregi), altfel centrul celei mai mari; apoi mediana pe eșantioane.
 * Fără fețe: centrul cadrului.
 */
export function cropX(faces: Face[], srcW: number, srcH: number): number {
  const cw = Math.min(srcW, Math.round((srcH * 9) / 16));
  const centers: number[] = [];
  for (const fs of mainFaces(faces).values()) {
    const left = Math.min(...fs.map((f) => f.x)) * srcW, right = Math.max(...fs.map((f) => f.x + f.w)) * srcW;
    const big = fs.reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a));
    centers.push(right - left <= cw ? (left + right) / 2 : (big.x + big.w / 2) * srcW);
  }
  centers.sort((a, b) => a - b);
  const cx = centers.length ? centers[Math.floor(centers.length / 2)] : srcW / 2;
  return Math.round(Math.max(0, Math.min(srcW - cw, cx - cw / 2)));
}

/** Fețele „principale” dintr-un eșantion: cel puțin CLIPPING.mainFaceRatio din lățimea celei mai mari (fără public din fundal). */
function mainFaces(faces: Face[]): Map<number, Face[]> {
  const byT = new Map<number, Face[]>();
  for (const f of faces) byT.set(f.t ?? 0, [...(byT.get(f.t ?? 0) ?? []), f]);
  for (const [t, fs] of byT) { const big = Math.max(...fs.map((f) => f.w)); byT.set(t, fs.filter((f) => f.w >= big * CLIPPING.mainFaceRatio)); }
  return byT;
}

/**
 * CC3 regula 1: într-un eșantion sunt două fețe principale care nu încap împreună în lățimea 9:16 (de la marginea stângă
 * a primei la marginea dreaptă a ultimei). Atunci un crop 9:16 ar tăia pe cineva sau ar sta între ei: momentul merge pe Headline.
 */
export function facesSplit(faces: Face[], srcW: number, srcH: number): boolean {
  const cw = Math.min(srcW, Math.round((srcH * 9) / 16));
  for (const fs of mainFaces(faces).values()) {
    if (fs.length < 2) continue;
    const left = Math.min(...fs.map((f) => f.x)) * srcW, right = Math.max(...fs.map((f) => f.x + f.w)) * srcW;
    if (right - left > cw) return true;
  }
  return false;
}

/** O față din analyze.py mouth: poziția și mișcarea medie a gurii (raportată la mișcarea cadrului). */
export interface MouthFace extends Face { motion: number; seen?: number }

/**
 * CC3 regula 2: cine vorbește. Dintre fețele principale, cea cu cea mai multă mișcare a gurii, dacă o bate pe a doua de
 * CLIPPING.speakerMargin ori; la egalitate întoarce prev (vorbitorul nu se schimbă pe ghicite). Fără fețe: null.
 */
export function pickSpeaker(faces: MouthFace[], prev: MouthFace | null = null): MouthFace | null {
  if (!faces.length) return prev;
  const big = Math.max(...faces.map((f) => f.w));
  const main = faces.filter((f) => f.w >= big * CLIPPING.mainFaceRatio).sort((a, b) => b.motion - a.motion);
  if (main.length === 1) return main[0];
  if (main[0].motion >= main[1].motion * CLIPPING.speakerMargin) return main[0];
  if (prev) {                                                            // la egalitate: aceeași față ca înainte, dacă e tot acolo
    const same = main.find((f) => Math.abs(f.x + f.w / 2 - (prev.x + prev.w / 2)) < 0.08);
    if (same) return same;
  }
  return main[0];
}

/** Bucățile de vorbire dintr-o scenă [a, b] (timpi relativi la moment), după segmentele transcrierii, de cel puțin minS. */
export function speechPieces(a: number, b: number, segs: [number, number][], minS = CLIPPING.speakerMinS): [number, number][] {
  const cuts = [a, ...segs.map(([s]) => s).filter((s) => s > a + minS && s < b - minS).sort((x, y) => x - y), b];
  const out: [number, number][] = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    if (out.length && cuts[i + 1] - cuts[i] < minS) { out[out.length - 1][1] = cuts[i + 1]; continue; }
    if (out.length && cuts[i] - out[out.length - 1][0] < minS) { out[out.length - 1][1] = cuts[i + 1]; continue; }
    out.push([cuts[i], cuts[i + 1]]);
  }
  return out;
}

/** Unește bucățile vecine din planul de cadraj care au aproape același x (sub CLIPPING.speakerMergeFrac din lățime) și aceeași stare split. */
export function mergePlan<T extends { start: number; x: number; split?: boolean }>(plan: T[], srcW: number): T[] {
  const out: T[] = [];
  for (const p of plan) {
    const last = out[out.length - 1];                                    // un pas nerezolvat (split) nu se pierde în unire
    if (last && last.split === p.split && Math.abs(last.x - p.x) < srcW * CLIPPING.speakerMergeFrac) continue;
    out.push(p);
  }
  return out;
}

/** CC3 regula 3 (QA pe tăietura finală): câte eșantioane n-au nicio față întreagă pe lățime (x ≥ 0 și x + w ≤ 1). */
export function facelessSamples(faces: Face[], samples: number): number {
  const whole = new Set(faces.filter((f) => f.x >= 0 && f.x + f.w <= 1).map((f) => f.t ?? 0));
  return Math.max(0, samples - whole.size);
}

/** Expresia x pentru filtrul crop: cadrajul fiecărei scene, pe rând (t = timpul în bucată). */
export function cropExpr(plan: { start: number; x: number }[]): string {
  if (!plan.length) return '0';
  let e = String(plan[plan.length - 1].x);
  for (let i = plan.length - 2; i >= 0; i--) e = `if(lt(t\\,${plan[i + 1].start.toFixed(3)})\\,${plan[i].x}\\,${e})`;
  return e;
}
