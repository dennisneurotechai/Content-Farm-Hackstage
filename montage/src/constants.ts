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
/** Sub replici muzica scade singură (SOUND.duck); MUSIC_GAIN_DB e nivelul ei între replici. */
export const MUSIC_FADE_OUT_S = 1.5;

/** Eticheta AI, obligatorie pe tot conținutul (regula 9.2). */
export const AI_LABEL_TEXT = 'Conținut generat cu AI';

/**
 * Fonturile (preseturile NeuroEdits, docs/14-editing-clipping.md): Inter Tight 800 pentru tot textul, Instrument Serif italic
 * pentru cuvintele-cheie. Ambele OFL, în montage/assets/fonts (licențele lângă ele), date lui libass prin fontsdir; au diacriticele.
 * Inter Tight e instanțiat la grosimea 800 din fontul variabil (fontTools), deci stilurile nu cer bold sintetic.
 */
export const FONT = 'Inter Tight ExtraBold';
export const FONT_SERIF = 'Instrument Serif';
export const FONTS_DIR = 'assets/fonts';

/**
 * Stilurile textelor (ASS, randate cu libass), în pixeli pe cadrul 1080x1920.
 * Marginile țin textul în afara zonelor acoperite de interfața TikTok/Instagram
 * (jos ~25%: descriere și butoane; dreapta: like, comentarii).
 */
export const TEXT_STYLES = {
  subtitles: { size: 72, bold: true, align: 2, marginV: 520, marginH: 90, box: false },   // jos, centrat, mai mari (M2e)
  text:      { size: 76, bold: true, align: 8, marginV: 300, marginH: 90, box: true },    // sus, centrat, pe fundal
  label:     { size: 30, bold: false, align: 9, marginV: 120, marginH: 40, box: true },   // dreapta sus
} as const;

/**
 * Stilurile de subtitrare pe cuvinte (K1): word = un cuvânt odată, mare, în centrul de jos; karaoke = replica întreagă,
 * cuvântul rostit se colorează (ASS \k: SecondaryColour înainte, PrimaryColour după). Culori ASS &HAABBGGRR.
 */
export const WORD_STYLES = {
  word:    { size: 110, primary: '&H0000E5FF', secondary: '&H0000E5FF', marginV: 600 },   // galben, un cuvânt
  karaoke: { size: 72,  primary: '&H0000E5FF', secondary: '&H00FFFFFF', marginV: 520 },   // alb, cuvântul rostit devine galben
} as const;

/**
 * Presetul Headline (letterbox, emisiuni cu doi oameni): video 16:9 centrat pe negru (1080x608, de la y 656),
 * sus un titlu-hook de 2–3 rânduri pe tot clipul (aliniat jos, ultimul rând la y≈titleBottom, deasupra imaginii),
 * cuvântul-cheie (*între stele* în text) în Instrument Serif italic #8DBBF6; jos, în banda goală, subtitrări scurte
 * de cel mult chunkWords cuvinte, deci niciodată peste fețe. Fără zoom, fără SFX.
 */
export const HEADLINE = {
  titleSize: 74, titleBottom: 610, titleMarginH: 70, keySize: 92, keyColour: '&H00F6BB8D',
  // subtitrările de jos sunt secundare (titlul e singurul text mare): mai mici, gri deschis; bucăți rupte la punctuație
  subSize: 50, subTop: 1300, subMarginH: 110, chunkWords: 4, subColour: '&H00C8C8C8',
} as const;

/** Geometria textului randat (libass): înălțimea rândului față de mărimea fontului și fundalul casetei (Outline la BorderStyle 3). */
export const OUTPUT_TEXT = { lineHeight: 1.2, boxPad: 14 } as const;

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
  linksName: 'LINKURI.txt',        // exportul cu linkuri: lista fișierelor media cu URL-ul public al fiecăruia
  fetchSh: 'descarca-media.sh',    // Mac / Linux: descarcă fișierele în media/ (curl)
  fetchPs1: 'descarca-media.ps1',  // Windows: la fel, cu PowerShell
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

/**
 * Sunetul (M2d). Fiecare cadru își aduce vocea spre shotTargetLufs (cel mult maxShotGainDb în plus: nu amplificăm zgomot),
 * apoi dialogul trece prin compresor, patul de ambient (room tone-ul cadrului, în buclă) umple golurile la bedGainDb sub voce,
 * muzica scade sub replici (ducking), iar mixul final se normalizează în două treceri la targetLufs, vârf truePeakDb.
 * roomWindowS / roomHopS: căutarea celei mai liniștite bucăți ne-tăcute din cadru (peste silenceDb).
 */
export const SOUND = {
  targetLufs: -14, truePeakDb: -1.5, lra: 11,                // vârful: -1,5 dBTP (regula NeuroEdits, era -1)
  tpMarginDb: 0.5,                 // loudnorm țintește vârful cu atât sub truePeakDb; codarea AAC îl mai poate urca
  limiterMin: 0.0625, limiterAttackMs: 5, limiterReleaseMs: 50, limiterRate: 192000,   // limitatorul dinaintea loudnorm (0.0625 = minimul alimiter, -24 dB)
  tpFixPasses: 2, tpFixExtraDb: 0.2,   // dacă fișierul final are vârful peste truePeakDb: sunetul recodat mai încet cu depășirea + extra
  shotTargetLufs: -18, maxShotGainDb: 12,
  compressor: 'acompressor=threshold=-20dB:ratio=3:attack=5:release=120:makeup=2',
  bedGainDb: -3, bedFadeS: 0.05, roomWindowS: 1, roomHopS: 0.1, silenceDb: -65, rate: 16000,
  duck: 'sidechaincompress=threshold=0.02:ratio=8:attack=15:release=350',
} as const;

/**
 * Subtitrările pe vorbire (M2e): o replică pe eveniment, cel mult maxLines rânduri (câte caractere încap pe rând se calculează
 * în speech.ts din mărimea stilului subtitles și CHAR_WIDTH). Replicile mai scurte de minEventS pe axa clipului se sar.
 * Vorbirea nu se taie: începutul static (headSkipS) se sare doar până la speechLeadS înainte de primul cuvânt, iar finalul cadrului
 * se lungește până la ultimul cuvânt + speechTailS, cu cel mult maxExtendS în plus față de storyboard.
 */
export const SUBS = { maxLines: 2, minEventS: 0.25, speechLeadS: 0.05, speechTailS: 0.15, maxExtendS: 1.5 } as const;

/**
 * Locurile posibile pentru textul pe ecran (M2f), în ordinea preferinței: align ASS (8 = sus, 2 = jos, 5 = centru) și marginea verticală.
 * Se alege primul loc care nu atinge nicio față găsită pe cadru; dacă toate ating, cel cu cea mai mică suprapunere.
 * „lower” stă deasupra subtitrărilor (care pornesc de la TEXT_STYLES.subtitles.marginV, 2 rânduri), în zona sigură TikTok / Reels.
 */
export const TEXT_PLACES = {
  top:    { align: 8, marginV: 300 },
  high:   { align: 8, marginV: 150 },
  lower:  { align: 2, marginV: 760 },
} as const;
export type TextPlace = keyof typeof TEXT_PLACES | 'center';
/** Lățimea medie a unui caracter, ca fracțiune din mărimea fontului (Noto Sans Bold), pentru estimarea înălțimii textului. */
export const CHAR_WIDTH = 0.56;

/**
 * Cadrele arse (M2g): lanterna sau flare-ul ridică negrul întregii imagini, deci un frame e ars când percentila de jos
 * a luminanței (YLOW, signalstats) trece de burnRatio × mediana cadrului și de mediană + burnMinRise.
 * Calibrat pe a880b631 (12 dec): cadrul 4 cu lanterna 2,9×, festivalul cu lasere (cadrul 6) 1,4×, restul ≤ 1,23×.
 * Din cadru rămâne cea mai lungă bucată curată, dacă are cel puțin TRANSITIONS.minShotS.
 */
export const BURN = { ratio: 1.8, minRise: 15, probeWidth: 180, probeHeight: 320 } as const;

/** Cardul final (M2g): după ultimul cadru, cu cta.text pe fundalul primului cadru (estompat și întunecat), ca bucla să se lege. */
export const END_CARD = { durationS: 1.2, blur: 20, brightness: -0.1, file: 'card.mp4' } as const;

/**
 * Efectele sonore pe pista sfx (M3c), sub sunetul nativ al cadrului: fiecare adus la SFX_LEVEL.targetLufs
 * (vocea stă la SOUND.shotTargetLufs, deci efectul rămâne cu ~8 dB sub ea), cel mult ±maxGainDb.
 * Efectele ElevenLabs ies foarte diferit ca nivel (12 dec: -42 și -45 LUFS pe aceeași cerere). SFX_GAIN_DB: când nivelul nu e știut.
 */
export const SFX_LEVEL = { targetLufs: -26, maxGainDb: 20 } as const;
export const SFX_GAIN_DB = -10;
export const SFX_FADE_S = 0.1;

/** Versiunea analizelor pe cadru; schimbată = analizele din cache se refac. */
export const ANALYSIS_VERSION = 1;

/** Analizele Python (py/analyze.py), căi relative la montage/; limba transcrierii; cât poate dura o analiză. */
export const PY = { python: '.venv/bin/python', script: 'py/analyze.py', language: 'ro', timeoutMs: 180_000 } as const;

/**
 * Clipping din emisiuni (K1): momentele alese au între minS și maxS, cel mult maxMoments, fără suprapuneri.
 * Reîncadrarea 9:16: un singur cadraj fix pe scenă (tăieturile de scenă găsite cu FFmpeg, prag sceneThreshold),
 * centrat pe fața cea mai mare (mediana pe facesPerScene probe); fără față, pe centru. hookS: cât stă hook-ul pe ecran la început.
 * mainFaceRatio (CC3): o față contează doar dacă are măcar atâta din lățimea celei mai mari din eșantion (publicul din fundal nu);
 * două fețe principale care nu încap împreună în 9:16 sau o tăietură cu eșantioane fără față întreagă trec momentul pe Headline.
 * Vorbitorul activ (CC3 regula 2, presetul vertical): o scenă cu doi oameni se împarte pe bucățile de vorbire din transcriere
 * (cel puțin speakerMinS); pe fiecare, crop pe fața cu cea mai multă mișcare a gurii, dacă bate a doua față de speakerMargin ori
 * (altfel rămâne vorbitorul de dinainte); bucățile vecine cu cadraj apropiat (sub speakerMergeFrac din lățime) se unesc.
 * transcribeTimeoutMs: transcrierea unui episod întreg (Whisper pe GPU face ~1 h de emisiune în câteva minute).
 */
export const CLIPPING = {
  minS: 15, maxS: 60, minMoments: 5, maxMoments: 10, sceneThreshold: 0.3, minSceneS: 0.8, hookS: 3.5,
  maxHeight: 1080, transcribeTimeoutMs: 20 * 60_000, maxPromptChars: 180_000, cutMaxrate: '5M', mainFaceRatio: 0.5,
  speakerMinS: 1.5, speakerMargin: 1.25, speakerMergeFrac: 0.04,
  facelessMax: 1,   // QA: un eșantion din 8 fără față se tolerează (mâna la față când râde); mai multe = Headline
  label: 'Clip ales și montat cu AI',
  styles: ['block', 'word', 'karaoke', 'headline'] as const,
} as const;
export type SubtitleStyle = (typeof CLIPPING.styles)[number];
export type Layout = 'fill' | 'letterbox';
