// Construiește clips.timeline (formatul din docs/02-plan.md, versiunea 1) din storyboard
// și din cadrele video găsite. Funcție pură: nu citește fișiere și nu rulează FFmpeg.
// Folosit de worker/src/handlers/montage-render.ts; citit de render.ts și de exportul Premiere.
import { AI_LABEL_TEXT, MUSIC_GAIN_DB, OUTPUT, TIMELINE_VERSION, TRANSITIONS } from './constants.ts';
import type { MusicInfo } from './music.ts';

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
  gain_db?: number;
}
export type TrackKind = 'video' | 'voice' | 'sfx' | 'music' | 'subtitles' | 'text' | 'label';
export interface Track { kind: TrackKind; items: TimelineItem[] }
export interface Timeline {
  version: number; width: number; height: number; fps: number;
  duration_s: number; tracks: Track[];
  overrides?: Record<string, unknown>;  // overrides-urile variantei (variants.ts), păstrate pentru refacere
  music_analysis?: { bpm?: number; drop_s?: number };  // ce a găsit analiza piesei (music.ts), pentru verificare
}

/** Un cadru video disponibil: fișierul și ce a aflat ffprobe despre el. */
export interface ShotMedia { shot_index: number; src: string; duration_s: number; has_audio: boolean }

/** Părțile din storyboard (docs/02-plan.md) de care are nevoie montajul. */
export interface Storyboard {
  music?: { asset?: string; drop_at_shot?: number; drop_s?: number };
  order?: number[];                // ordinea cadrelor (variante: alt hook); lipsă = după index
  shots: { index: number; duration_s?: number; dialogue?: { line: string }[]; on_screen_text?: string; cut_in?: { type?: string } }[];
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
export function buildTimeline(sb: Storyboard, media: ShotMedia[], musicSrc?: string, music?: number | MusicInfo): Timeline {
  const info: MusicInfo | undefined = typeof music === 'number' ? { duration_s: music, beats: [] } : music;
  const { headSkipS, minShotS, smashSilenceS } = TRANSITIONS;
  const byShot = new Map(media.map((m) => [m.shot_index, m]));
  const order = sb.order ? sb.order.map((index) => ({ index, duration_s: sb.shots.find((s) => s.index === index)?.duration_s }))
    : sb.shots.length ? [...sb.shots].sort((a, b) => a.index - b.index) : media.map((m) => ({ index: m.shot_index }));
  const video: TimelineItem[] = [], subtitles: TimelineItem[] = [], text: TimelineItem[] = [];
  for (const shot of order) {
    const m = byShot.get(shot.index);
    if (!m) continue;                                                    // cadru fără video: sărit
    const inS = m.duration_s - headSkipS >= minShotS ? headSkipS : 0;    // începutul static, sărit dacă rămâne destul
    const want = (shot as { duration_s?: number }).duration_s || m.duration_s;   // fără durată în storyboard: tot fișierul
    const d = r3(Math.min(m.duration_s - inS, want));
    video.push({ src: m.src, start_s: 0, in_s: inS, duration_s: d, shot_index: shot.index, audio: m.has_audio });
    const full = sb.shots.find((s) => s.index === shot.index);
    const lines = (full?.dialogue ?? []).map((x) => x.line).filter(Boolean);
    if (lines.length) subtitles.push({ text: lines.join(' '), start_s: 0, duration_s: d, shot_index: shot.index });
    if (full?.on_screen_text) text.push({ text: full.on_screen_text, start_s: 0, duration_s: d, shot_index: shot.index });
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
    if (info?.beats.length) snapToBeats(video, info.beats.map((b) => b - inS), byShot, dropShot);
    out.push({ src: musicSrc, start_s: 0, in_s: r3(inS), duration_s: 0, gain_db: MUSIC_GAIN_DB });
  }
  layout(video);
  const total = r3(video.reduce((t, v) => t + v.duration_s, 0));
  if (out.length) out[0].duration_s = total;
  applyAudioCuts(video, kind, byShot);
  // smash: liniște scurtă (sunetul cadrului vechi și muzica) chiar înainte de tăietură
  video.forEach((v, i) => {
    if (i === 0 || kind[i] !== 'smash') return;
    const prev = video[i - 1];
    if (prev.audio) prev.audio_duration_s = r3(Math.max(0, Math.min(prev.audio_duration_s!, v.start_s - prev.audio_start_s! - smashSilenceS)));
    mute.push([r3(Math.max(0, v.start_s - smashSilenceS)), v.start_s]);
  });
  if (out.length && mute.length) out[0].mute = mute;
  realign(video, subtitles, text);

  return {
    version: TIMELINE_VERSION, width: OUTPUT.width, height: OUTPUT.height, fps: OUTPUT.fps, duration_s: total,
    tracks: [
      { kind: 'video', items: video },
      { kind: 'voice', items: [] },
      { kind: 'sfx', items: [] },
      { kind: 'music', items: out },
      { kind: 'subtitles', items: subtitles },
      { kind: 'text', items: text },
      { kind: 'label', items: [{ text: AI_LABEL_TEXT, start_s: 0, duration_s: total }] },
    ],
    ...(info?.beats.length && { music_analysis: { bpm: info.bpm, drop_s: info.drop_s } }),
  };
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
