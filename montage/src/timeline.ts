// Construiește clips.timeline (formatul din docs/02-plan.md, versiunea 1) din storyboard, din cadrele video găsite
// și, opțional, din analizele lor (vorbire, fețe, cadre arse, sunet), efectele sonore și cardul final.
// Funcție pură: nu citește fișiere și nu rulează FFmpeg.
// Folosit de worker/src/handlers/montage-render.ts; citit de render.ts și de exportul Premiere.
import { AI_LABEL_TEXT, CLIPPING, END_CARD, MUSIC_GAIN_DB, OUTPUT, SFX_GAIN_DB, SFX_LEVEL, SOUND, SUBS, TIMELINE_VERSION, TRANSITIONS } from './constants.ts';
import type { MusicInfo } from './music.ts';
import { placeText, type Face, type TextPlace } from './placement.ts';
import { noOverlap, speechEvents, speechSpan, spokenIn, type Speech, type SubEvent, type Word } from './speech.ts';
import type { Layout, SubtitleStyle } from './constants.ts';
import type { ShotAudio } from './shot-audio.ts';

export interface TimelineItem {
  src?: string;                    // calea din bucket-ul media sau URL
  text?: string;                   // pentru subtitrări, text pe ecran, etichetă
  start_s: number;                 // poziția pe axa clipului
  in_s?: number;                   // de unde se ia din sursă
  duration_s: number;
  shot_index?: number;
  audio?: boolean;                 // video: sunetul nativ intră în mixaj
  audio_start_s?: number;          // video: sunetul cadrului, dacă diferă de imagine (J-cut / L-cut)
  audio_in_s?: number;
  audio_duration_s?: number;
  cut_in?: string;                 // video: tipul tăieturii spre acest cadru (shot.cut_in.type)
  mute?: [number, number][];       // muzica: intervale pe axa clipului cu liniște (înainte de smash)
  gain_db?: number;                // muzica, sfx: nivelul; video: cât se ridică / coboară sunetul cadrului (M2d)
  spoken?: string;                 // video: ce s-a rostit de fapt în bucata folosită (Whisper, M2e)
  room_in_s?: number;              // video: room tone-ul cadrului (bucata liniștită din sursă), pus în buclă ca pat de ambient (M2d)
  room_duration_s?: number;
  bed_duration_s?: number;         // video: cât ține patul de ambient de la start_s (se oprește înainte de liniștea unui smash)
  card?: boolean;                  // video: cardul final cu CTA (M2g)
  place?: TextPlace;               // text: locul pe ecran, ales ca să nu acopere fețe (M2f)
  words?: Word[];                  // subtitrări: cuvintele cu timpii lor pe axa clipului (stilurile word și karaoke, K1)
}
export type TrackKind = 'video' | 'voice' | 'sfx' | 'music' | 'subtitles' | 'text' | 'label';
export interface Track { kind: TrackKind; items: TimelineItem[] }
export interface Timeline {
  version: number; width: number; height: number; fps: number;
  duration_s: number; tracks: Track[];
  overrides?: Record<string, unknown>;  // overrides-urile variantei (variants.ts), păstrate pentru refacere
  music_analysis?: { bpm?: number; drop_s?: number };  // ce a găsit analiza piesei (music.ts), pentru verificare
  subtitle_style?: SubtitleStyle;  // block (implicit), word, karaoke sau headline (K1)
  layout?: Layout;                 // letterbox = video 16:9 centrat pe negru (presetul Headline); lipsă = umple cadrul 9:16
}

/** Ce s-a aflat despre un cadru (montage/src/analysis.ts); orice parte poate lipsi (analiza a căzut sau nu s-a rulat). */
export interface ShotAnalysis {
  speech?: Speech;                 // transcrierea, timpi în sursă; prezentă = subtitrările urmează vorbirea
  faces?: Face[];                  // fețele găsite, t în sursă
  clean?: [number, number];        // bucata fără frame-uri arse, în sursă (lipsă = tot fișierul e curat)
  audio?: ShotAudio;               // nivelul și room tone-ul
}

/** Intrările opționale ale montajului, pe lângă storyboard și cadre. */
export interface TimelineExtras {
  analysis?: Record<number, ShotAnalysis>;   // pe shot_index
  sfx?: Record<number, { src: string; lufs?: number }>;   // efectul sonor al cadrului (fișierul și nivelul măsurat), pe shot_index
  endCard?: { src: string; text: string };   // fișierul cardului final și textul lui (cta.text)
}

/** Un cadru video disponibil: fișierul și ce a aflat ffprobe despre el. */
export interface ShotMedia { shot_index: number; src: string; duration_s: number; has_audio: boolean }

/** Părțile din storyboard (docs/02-plan.md) de care are nevoie montajul. */
export interface Storyboard {
  music?: { asset?: string; drop_at_shot?: number; drop_s?: number };
  order?: number[];                // ordinea cadrelor (variante: alt hook); lipsă = după index
  shots: { index: number; duration_s?: number; dialogue?: { line: string }[]; on_screen_text?: string; cut_in?: { type?: string }; sfx?: string; sfx_prompt?: string }[];
  cta?: { text?: string; url?: string };
  subtitles?: boolean;             // false = fără subtitrări deloc, nici cele din vorbire (variante: overrides.subtitles)
  subtitle_style?: SubtitleStyle;  // stilul subtitrărilor (variante: overrides.subtitle_style)
  source_footage?: boolean;        // filmare reală (clipping, K1): fără head skip, fără tăierea cadrelor arse, tot fișierul, hook doar la început
  label?: string;                  // textul etichetei din colț (lipsă = AI_LABEL_TEXT)
  layout?: Layout;                 // letterbox = presetul Headline (titlu sus pe tot clipul, subtitrări în banda de jos)
}

/** Rotunjește la o miime de secundă, ca timpii din JSON să rămână lizibili. */
const r3 = (n: number) => Math.round(n * 1000) / 1000;

/**
 * Pune cadrele unul după altul, în ordinea sb.order (variante) sau după index, și aplică regia (docs/12-regie.md §5).
 * Fiecare cadru sare primele TRANSITIONS.headSkipS din fișier (modelele pornesc static), apoi se taie la shot.duration_s.
 * Cadrele din storyboard fără video sunt sărite (montajul merge cu ce există).
 * music: durata piesei sau analiza ei (music.ts): drop-ul cade pe music.drop_at_shot sau pe primul smash,
 * iar tăieturile se lipesc de cel mai apropiat beat (±beatSnapS), cât permit fișierele.
 */
export function buildTimeline(sb: Storyboard, media: ShotMedia[], musicSrc?: string, music?: number | MusicInfo, extras: TimelineExtras = {}): Timeline {
  const info: MusicInfo | undefined = typeof music === 'number' ? { duration_s: music, beats: [] } : music;
  const { headSkipS, minShotS, smashSilenceS } = TRANSITIONS;
  const an = extras.analysis ?? {};
  const byShot = new Map(media.map((m) => [m.shot_index, m]));
  const usable = new Map<number, ShotMedia>();                           // cadrele cu sfârșitul curat (fără arsura de la final)
  const order = sb.order ? sb.order.map((index) => ({ index, duration_s: sb.shots.find((s) => s.index === index)?.duration_s }))
    : sb.shots.length ? [...sb.shots].sort((a, b) => a.index - b.index) : media.map((m) => ({ index: m.shot_index }));
  const video: TimelineItem[] = [], subtitles: TimelineItem[] = [], text: TimelineItem[] = [];
  for (const shot of order) {
    const m = byShot.get(shot.index);
    if (!m) continue;                                                    // cadru fără video: sărit
    const a = an[shot.index];
    // bucata curată (M2g): fără frame-urile arse, dacă rămâne destul din ea
    const raw = sb.source_footage === true;                              // filmare reală: se ia tot fișierul, cum e
    const [lo, hi] = !raw && a?.clean && a.clean[1] - a.clean[0] >= minShotS ? a.clean : [0, m.duration_s];
    usable.set(shot.index, { ...m, duration_s: hi });
    const span = a?.speech && m.has_audio ? speechSpan(a.speech) : undefined;
    let inS = !raw && hi - lo - headSkipS >= minShotS ? r3(lo + headSkipS) : lo;    // începutul static, sărit dacă rămâne destul
    if (span && span[0] - SUBS.speechLeadS < inS) inS = r3(Math.max(lo, span[0] - SUBS.speechLeadS));   // fără să taie prima vorbă
    let want = (!raw && (shot as { duration_s?: number }).duration_s) || hi - inS;   // fără durată în storyboard: tot fișierul
    if (span && span[1] + SUBS.speechTailS > inS + want) want = Math.min(span[1] + SUBS.speechTailS - inS, want + SUBS.maxExtendS);  // nici ultima
    const d = r3(Math.min(hi - inS, want));
    video.push({ src: m.src, start_s: 0, in_s: inS, duration_s: d, shot_index: shot.index, audio: m.has_audio });
    const full = sb.shots.find((s) => s.index === shot.index);
    const lines = (full?.dialogue ?? []).map((x) => x.line).filter(Boolean);
    // fără transcriere: replicile din storyboard, pe tot cadrul; cu transcriere, subtitrările se fac după vorbire (mai jos)
    if (lines.length && !span && !a?.speech) subtitles.push({ text: lines.join(' '), start_s: 0, duration_s: d, shot_index: shot.index });
    const ost = stripAiLabel(full?.on_screen_text);                      // eticheta AI o pune montajul o singură dată, în colț
    if (ost) text.push({ text: ost, start_s: 0, duration_s: d, shot_index: shot.index });
  }
  if (!video.length) throw new Error('niciun cadru video pentru montaj');
  const kind = video.map((v) => sb.shots.find((s) => s.index === v.shot_index)?.cut_in?.type ?? 'hard');
  video.forEach((v, i) => { v.cut_in = kind[i]; });
  trimJCuts(video, kind);
  layout(video);

  // muzica: drop-ul (din storyboard sau găsit în piesă) cade pe cadrul ales sau pe primul smash
  const out: TimelineItem[] = [];
  const mute: [number, number][] = [];
  if (musicSrc) {
    const dropShot = sb.music?.drop_at_shot ?? video.find((_, i) => kind[i] === 'smash')?.shot_index;
    const dropS = sb.music?.drop_s ?? info?.drop_s;
    const dropAt = dropShot !== undefined ? video.find((v) => v.shot_index === dropShot)?.start_s : undefined;
    let inS = dropAt !== undefined && dropS !== undefined ? Math.max(0, dropS - dropAt) : 0;
    if (info && inS >= info.duration_s) inS = 0;                         // drop în afara piesei: de la început
    // tăieturile pe beat: beat-urile piesei mutate pe axa clipului; tăietura drop-ului rămâne fixă
    if (info?.beats.length) snapToBeats(video, info.beats.map((b) => b - inS), usable, dropShot);
    out.push({ src: musicSrc, start_s: 0, in_s: r3(inS), duration_s: 0, gain_db: MUSIC_GAIN_DB });
  }
  layout(video);
  applyAudioCuts(video, kind, usable);
  // smash: liniște scurtă (sunetul cadrului vechi și muzica) chiar înainte de tăietură
  video.forEach((v, i) => {
    if (i === 0 || kind[i] !== 'smash') return;
    const prev = video[i - 1];
    if (prev.audio) prev.audio_duration_s = r3(Math.max(0, Math.min(prev.audio_duration_s!, v.start_s - prev.audio_start_s! - smashSilenceS)));
    mute.push([r3(Math.max(0, v.start_s - smashSilenceS)), v.start_s]);
  });
  if (out.length && mute.length) out[0].mute = mute;
  realign(video, subtitles, text);
  if (sb.source_footage && sb.layout !== 'letterbox') for (const it of text) it.duration_s = r3(Math.min(it.duration_s, CLIPPING.hookS));   // filmare reală: hook-ul doar la început

  // subtitrările pe vorbirea reală (M2e): replicile auzite, la momentul lor, plus ce s-a rostit de fapt pe fiecare cadru
  const heard: SubEvent[] = [];
  for (const v of video) {
    const sp = an[v.shot_index!]?.speech;
    if (!sp || !v.audio) continue;
    v.spoken = spokenIn(sp, v.audio_in_s!, v.audio_duration_s!);
    heard.push(...speechEvents(sp, v.audio_in_s!, v.audio_start_s!, v.audio_duration_s!).map((e) => ({ ...e, shot_index: v.shot_index })));
  }
  if (sb.subtitles !== false) for (const e of noOverlap(heard) as (SubEvent & { shot_index?: number })[])
    subtitles.push({ text: e.text, start_s: e.start_s, duration_s: r3(e.end_s - e.start_s), shot_index: e.shot_index, ...(e.words && { words: e.words }) });
  subtitles.sort((x, y) => x.start_s - y.start_s);

  // textul pe ecran nu acoperă fețe (M2f): fețele din bucata folosită a cadrului
  for (const it of text) {
    const v = video.find((x) => x.shot_index === it.shot_index);
    const faces = an[it.shot_index!]?.faces;
    if (!v || !faces) continue;
    const used = faces.filter((f) => f.t === undefined || (f.t >= (v.in_s ?? 0) && f.t <= (v.in_s ?? 0) + v.duration_s));
    it.place = placeText(it.text ?? '', used.length ? used : faces, OUTPUT.width, OUTPUT.height);
  }

  // sunetul (M2d): fiecare cadru adus spre SOUND.shotTargetLufs (plafonat), room tone-ul lui ca pat continuu sub imagine
  video.forEach((v, i) => {
    const au = an[v.shot_index!]?.audio;
    if (!v.audio || !au) return;
    if (Number.isFinite(au.lufs)) v.gain_db = r3(Math.max(-SOUND.maxShotGainDb, Math.min(SOUND.maxShotGainDb, SOUND.shotTargetLufs - au.lufs)));
    if (au.room_in_s !== undefined) {
      v.room_in_s = au.room_in_s; v.room_duration_s = au.room_duration_s;
      v.bed_duration_s = r3(Math.max(0, v.duration_s - (kind[i + 1] === 'smash' ? smashSilenceS : 0)));   // liniștea dinaintea smash-ului rămâne
    }
  });
  // efectele sonore (M3c): pe durata imaginii cadrului, sub sunetul lui
  const sfx: TimelineItem[] = [];
  video.forEach((v, i) => {
    const x = extras.sfx?.[v.shot_index!];
    if (!x) return;
    // efectul adus la SFX_LEVEL.targetLufs (plafonat); fără măsurătoare, coborât cu SFX_GAIN_DB
    const gain = x.lufs !== undefined && Number.isFinite(x.lufs)
      ? Math.max(-SFX_LEVEL.maxGainDb, Math.min(SFX_LEVEL.maxGainDb, SFX_LEVEL.targetLufs - x.lufs)) : SFX_GAIN_DB;
    sfx.push({ src: x.src, start_s: v.start_s, in_s: 0, duration_s: r3(Math.max(0, v.duration_s - (kind[i + 1] === 'smash' ? smashSilenceS : 0))),
      gain_db: r3(gain), shot_index: v.shot_index });
  });

  // cardul final (M2g): după ultimul cadru, cu cta.text în centru
  let total = r3(video.reduce((t, v) => t + v.duration_s, 0));
  if (extras.endCard) {
    const last = video[video.length - 1];
    if (last.bed_duration_s !== undefined) last.bed_duration_s = r3(last.bed_duration_s + END_CARD.durationS);   // ambientul continuă sub card
    video.push({ src: extras.endCard.src, start_s: total, in_s: 0, duration_s: END_CARD.durationS, audio: false, cut_in: 'hard', card: true });
    text.push({ text: extras.endCard.text, start_s: total, duration_s: END_CARD.durationS, place: 'center' });
    total = r3(total + END_CARD.durationS);
  }
  if (out.length) out[0].duration_s = total;

  return {
    version: TIMELINE_VERSION, width: OUTPUT.width, height: OUTPUT.height, fps: OUTPUT.fps, duration_s: total,
    tracks: [
      { kind: 'video', items: video },
      { kind: 'voice', items: [] },
      { kind: 'sfx', items: sfx },
      { kind: 'music', items: out },
      { kind: 'subtitles', items: subtitles },
      { kind: 'text', items: text },
      { kind: 'label', items: [{ text: sb.label || AI_LABEL_TEXT, start_s: 0, duration_s: total }] },
    ],
    ...(sb.subtitle_style && sb.subtitle_style !== 'block' && { subtitle_style: sb.subtitle_style }),
    ...(sb.layout === 'letterbox' && { layout: 'letterbox' as const }),
    ...(info?.beats.length && { music_analysis: { bpm: info.bpm, drop_s: info.drop_s } }),
  };
}

/** Textul de pe ecran fără eticheta AI scrisă în el (ex. „Titlu · Conținut generat cu AI”); gol = fără text. */
export function stripAiLabel(t?: string): string | undefined {
  if (!t) return undefined;
  const out = t.split('·').map((x) => x.trim()).filter((x) => x && x.toLowerCase() !== AI_LABEL_TEXT.toLowerCase()).join(' · ');
  return out || undefined;
}

/** Așază cadrele unul după altul (start_s din durate). */
function layout(video: TimelineItem[]): void {
  let t = 0;
  for (const v of video) { v.start_s = r3(t); t += v.duration_s; }
}

/** J-cut, partea de imagine: cadrul nou pierde jCutS din față (sunetul lui intră atunci peste cadrul vechi). */
function trimJCuts(video: TimelineItem[], kind: string[]): void {
  const { jCutS: J, minShotS } = TRANSITIONS;
  for (let i = 1; i < video.length; i++) {
    const cur = video[i];
    if (kind[i] === 'j_cut' && cur.audio && cur.duration_s - J >= minShotS) {
      cur.in_s = r3((cur.in_s ?? 0) + J);
      cur.duration_s = r3(cur.duration_s - J);
    }
  }
}

/**
 * Lipește fiecare tăietură de cel mai apropiat beat (cel mult beatSnapS), local: cadrul din stânga
 * se lungește sau se scurtează cu cât se mută tăietura, cel din dreapta invers, deci restul tăieturilor nu se mișcă.
 * O mutare se face doar dacă fișierele au destul material și cadrele rămân de cel puțin minShotS.
 */
function snapToBeats(video: TimelineItem[], beats: number[], media: Map<number, ShotMedia>, dropShot?: number): void {
  const { beatSnapS, minShotS } = TRANSITIONS;
  layout(video);
  for (let i = 1; i < video.length; i++) {
    const left = video[i - 1], right = video[i];
    if (right.shot_index === dropShot) continue;                        // drop-ul e deja pe beat
    const cut = right.start_s;
    let best: number | undefined;
    for (const b of beats) if (Math.abs(b - cut) <= beatSnapS && (best === undefined || Math.abs(b - cut) < Math.abs(best - cut))) best = b;
    if (best === undefined) continue;
    const d = r3(best - cut);
    if (!d) continue;
    const roomL = (media.get(left.shot_index!)?.duration_s ?? 0) - ((left.in_s ?? 0) + left.duration_s);
    const roomR = (media.get(right.shot_index!)?.duration_s ?? 0) - ((right.in_s ?? 0) + right.duration_s);
    const ok = d > 0 ? roomL >= d && right.duration_s - d >= minShotS : left.duration_s + d >= minShotS && roomR >= -d;
    if (!ok) continue;
    left.duration_s = r3(left.duration_s + d);
    right.duration_s = r3(right.duration_s - d);                       // începe mai târziu / devreme, se termină la fel
    right.start_s = r3(right.start_s + d);
  }
}

/** Pista de un anumit fel (goală dacă lipsește). */
export const track = (tl: Timeline, kind: TrackKind): TimelineItem[] => tl.tracks.find((x) => x.kind === kind)?.items ?? [];

/**
 * J-cut și L-cut: mută sunetul unui cadru față de imaginea lui, păstrând buzele sincronizate
 * (imaginea și sunetul aceluiași fișier se iau din același punct al sursei).
 * Se rulează după ce imaginile sunt așezate (start_s final).
 */
function applyAudioCuts(video: TimelineItem[], kind: string[], media: Map<number, ShotMedia>): void {
  const { jCutS: J, lCutS: L } = TRANSITIONS;
  // apoi sunetul, cu pozițiile imaginilor deja finale
  let t = 0;
  const starts = video.map((v) => { const s = t; t += v.duration_s; return s; });
  video.forEach((v, i) => { if (v.audio) { v.audio_start_s = r3(starts[i]); v.audio_in_s = v.in_s; v.audio_duration_s = v.duration_s; } });
  for (let i = 1; i < video.length; i++) {
    const prev = video[i - 1], cur = video[i];
    if (kind[i] === 'j_cut' && cur.audio && (cur.in_s ?? 0) >= J) {
      // sunetul cadrului nou intră mai devreme, din sursa lui (de la in_s - J), peste finalul cadrului anterior
      cur.audio_start_s = r3(starts[i] - J); cur.audio_in_s = r3((cur.in_s ?? 0) - J); cur.audio_duration_s = r3(cur.duration_s + J);
      if (prev.audio) prev.audio_duration_s = r3(Math.max(0, prev.audio_duration_s! - J));
    } else if (kind[i] === 'l_cut' && prev.audio) {
      // sunetul cadrului vechi continuă peste cel nou, cât are sursa
      const left = (media.get(prev.shot_index!)?.duration_s ?? 0) - ((prev.audio_in_s ?? 0) + prev.audio_duration_s!);
      const ext = Math.min(L, Math.max(0, left));
      if (ext > 0) {
        prev.audio_duration_s = r3(prev.audio_duration_s! + ext);
        if (cur.audio) { cur.audio_start_s = r3(starts[i] + ext); cur.audio_in_s = r3((cur.in_s ?? 0) + ext); cur.audio_duration_s = r3(cur.duration_s - ext); }
      }
    }
  }
}

/** Subtitrările și textul pe ecran urmează pozițiile finale ale cadrelor lor. */
function realign(video: TimelineItem[], ...tracks: TimelineItem[][]): void {
  for (const tr of tracks) for (const it of tr) {
    const v = video.find((x) => x.shot_index === it.shot_index);
    if (v) { it.start_s = v.start_s; it.duration_s = v.duration_s; }
  }
}
