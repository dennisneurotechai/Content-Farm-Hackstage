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
export const AI_LABEL_TEXT = 'Conținut generat cu AI';

/** Fontul tuturor textelor: are diacriticele românești; instalat pe lab (fonts-noto). */
export const FONT = 'Noto Sans';

/**
 * Stilurile textelor (ASS, randate cu libass), în pixeli pe cadrul 1080x1920.
 * Marginile țin textul în afara zonelor acoperite de interfața TikTok/Instagram
 * (jos ~25%: descriere și butoane; dreapta: like, comentarii).
 */
export const TEXT_STYLES = {
  subtitles: { size: 62, bold: true, align: 2, marginV: 520, marginH: 90, box: false },   // jos, centrat
  text:      { size: 76, bold: true, align: 8, marginV: 300, marginH: 90, box: true },    // sus, centrat, pe fundal
  label:     { size: 30, bold: false, align: 9, marginV: 120, marginH: 40, box: true },   // dreapta sus
} as const;

export const TIMELINE_VERSION = 1;

/**
 * Regia tăieturilor (docs/12-regie.md, secțiunea 5), după shot.cut_in.type:
 * j_cut: sunetul cadrului nou începe cu jCutS înaintea imaginii lui; l_cut: sunetul cadrului vechi continuă lCutS peste cel nou;
 * smash: tăietură seacă, cu smashSilenceS de liniște (sunet și muzică) chiar înainte, apoi drop-ul;
 * hard, on_action, match, jump, insert: tăietură simplă. Fără fade-uri decorative.
 * headSkipS: primele fracțiuni din fiecare video se sar (modelele pornesc static); beatSnapS: cât se poate muta o tăietură spre beat.
 */
export const TRANSITIONS = { jCutS: 0.5, lCutS: 0.6, minShotS: 1, headSkipS: 0.3, smashSilenceS: 0.2, beatSnapS: 0.25 } as const;

/** Exportul pentru Premiere (premiere.ts, xmeml.ts): XML Final Cut Pro 7, cu media într-un folder alăturat. */
export const PREMIERE = {
  xmemlVersion: 4,                 // versiunea pe care Premiere Pro o importă (File > Import)
  mediaDir: 'media',               // folderul cu fișierele, lângă XML, în arhivă
  xmlName: 'proiect.xml',
  srtName: 'subtitrari.srt',       // subtitrările și ca fișier SRT (Premiere le importă ca Captions)
  readmeName: 'CITESTE.txt',
} as const;

/**
 * Analiza piesei (music.ts): beat-urile și drop-ul, găsite automat.
 * Semnalul decodat mono la `rate`, în ferestre de `win` eșantioane, pas `hop`; tempo căutat între bpmMin și bpmMax.
 * Drop-ul = beat-ul după care energia (mai ales basul) crește cel mai mult, comparând dropWindowS înainte și după;
 * sub minDropDb diferență nu se consideră drop (piesa rămâne de la începutul ales de storyboard).
 */
export const MUSIC_ANALYSIS = { rate: 22050, hop: 256, win: 1024, bpmMin: 70, bpmMax: 180, bassHz: 150, dropWindowS: 4, minDropDb: 3 } as const;

/** Editările prin text (edits.ts): „mai scurt” păstrează cel mult această parte din durată (primul și ultimul cadru rămân). */
export const EDIT_SHORTER_RATIO = 0.75;
