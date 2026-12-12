// Constantele montajului (M2), într-un singur loc: formatul de ieșire, codecurile,
// plafonul de mărime al Supabase Free și eticheta AI. Folosite de timeline.ts și render.ts.

export const OUTPUT = {
  width: 1080,                     // vertical 9:16
  height: 1920,
  fps: 30,
  audioRate: 48000,                // Instagram și TikTok cer 44,1 sau 48 kHz
} as const;

export const ENCODE = {
  videoCodec: 'libx264',
  preset: 'veryfast',              // lab-ul are 24 de nuclee; veryfast ține montajul sub un minut
  crf: 21,
  maxrate: '6M',                   // plafon: 40 s × 6 Mbit/s ≈ 30 MB, sub limita de 50 MB
  bufsize: '12M',
  audioCodec: 'aac',
  audioBitrate: '192k',
} as const;

/** Limita pe fișier a bucket-ului media (Supabase Free, verificată pe proiect: 50 MB). */
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

/** Muzica stă sub vocea nativă a cadrelor. */
export const MUSIC_GAIN_DB = -14;
export const MUSIC_FADE_OUT_S = 1.5;

/** Eticheta AI, obligatorie pe tot conținutul (regula 9.2). */
export const AI_LABEL = {
  text: 'Conținut generat cu AI',
  font: 'Noto Sans',               // are diacriticele românești; instalat pe lab
  size: 34,
  margin: 40,
} as const;

export const TIMELINE_VERSION = 1;
