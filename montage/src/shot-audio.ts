// Analiza sunetului nativ al unui cadru (M2d): nivelul (LUFS) pe bucata folosită și „room tone”-ul,
// adică cea mai liniștită bucată ne-tăcută, pe care montajul o pune în buclă ca pat de ambient sub cadru.
// roomTone e pură (se testează pe eșantioane); analyzeShotAudio rulează FFmpeg. Folosit de montage-render.
import { SOUND } from './constants.ts';
import { decodeMono } from './audio.ts';
import { measure } from './loudness.ts';

/** Ce aflăm despre sunetul unui cadru; timpii sunt în fișierul sursă. */
export interface ShotAudio { lufs: number; room_in_s?: number; room_duration_s?: number }

/** Cea mai liniștită fereastră de roomWindowS peste pragul de liniște (RMS în dB); undefined dacă totul e liniște. */
export function roomTone(x: Float32Array, rate: number, offsetS = 0): { in_s: number; duration_s: number; db: number } | undefined {
  const win = Math.round(SOUND.roomWindowS * rate), hop = Math.round(SOUND.roomHopS * rate);
  if (x.length < win) return undefined;
  let best: { in_s: number; duration_s: number; db: number } | undefined;
  for (let s = 0; s + win <= x.length; s += hop) {
    let e = 0;
    for (let i = s; i < s + win; i++) e += x[i] * x[i];
    const db = 10 * Math.log10(e / win + 1e-12);
    if (db < SOUND.silenceDb) continue;                                  // liniște digitală: nu e ambient
    if (!best || db < best.db) best = { in_s: Math.round((offsetS + s / rate) * 1000) / 1000, duration_s: SOUND.roomWindowS, db };
  }
  return best;
}

/** Nivelul și room tone-ul bucății [in_s, in_s+duration_s) din fișier. */
export async function analyzeShotAudio(file: string, in_s: number, duration_s: number): Promise<ShotAudio> {
  const lufs = (await measure(file, in_s, duration_s)).integrated_lufs;
  const room = roomTone(await decodeMono(file, SOUND.rate, in_s, duration_s), SOUND.rate, in_s);
  return { lufs, ...(room && { room_in_s: room.in_s, room_duration_s: room.duration_s }) };
}
