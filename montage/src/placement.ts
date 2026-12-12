// Locul textului pe ecran (M2f): textul nu se pune peste fețe.
// Funcții pure: primesc fețele găsite pe cadru (fracțiuni din imagine, din py/analyze.py faces) și textul,
// întorc locul din TEXT_PLACES. Folosit de buildTimeline; ass.ts și exportul Premiere citesc locul ales.
import { CHAR_WIDTH, OUTPUT_TEXT, TEXT_PLACES, TEXT_STYLES, type TextPlace } from './constants.ts';

/** O față: colțul stânga-sus și mărimea, ca fracțiuni din lățimea / înălțimea imaginii. */
export interface Face { t?: number; x: number; y: number; w: number; h: number }

/** Înălțimea estimată a textului pe ecran (fracțiune din înălțime), după numărul de rânduri la lățimea utilă. */
export function textHeight(text: string, width: number, height: number): number {
  const s = TEXT_STYLES.text;
  const perLine = Math.max(1, Math.floor((width - 2 * s.marginH) / (s.size * CHAR_WIDTH)));
  const lines = Math.max(1, Math.ceil(text.length / perLine));
  return (lines * s.size * OUTPUT_TEXT.lineHeight + 2 * OUTPUT_TEXT.boxPad) / height;
}

/** Banda verticală [sus, jos) ocupată de text într-un loc, ca fracțiuni din înălțime. */
export function band(place: keyof typeof TEXT_PLACES, h: number, height: number): [number, number] {
  const p = TEXT_PLACES[place];
  if (p.align === 8) { const top = p.marginV / height; return [top, top + h]; }
  const bottom = 1 - p.marginV / height; return [bottom - h, bottom];
}

/** Cât din banda [a, b) acoperă fețele (suma suprapunerilor verticale, ponderată cu lățimea feței). */
export function overlap([a, b]: [number, number], faces: Face[]): number {
  return faces.reduce((sum, f) => sum + Math.max(0, Math.min(b, f.y + f.h) - Math.max(a, f.y)) * f.w, 0);
}

/** Primul loc fără fețe, în ordinea din TEXT_PLACES; dacă toate ating fețe, cel mai puțin acoperit. Fără fețe: „top”. */
export function placeText(text: string, faces: Face[], width: number, height: number): keyof typeof TEXT_PLACES {
  const h = textHeight(text, width, height);
  const places = Object.keys(TEXT_PLACES) as (keyof typeof TEXT_PLACES)[];
  let best = places[0], bestCover = Infinity;
  for (const p of places) {
    const c = overlap(band(p, h, height), faces);
    if (c === 0) return p;
    if (c < bestCover) { best = p; bestCover = c; }
  }
  return best;
}

export type { TextPlace };
