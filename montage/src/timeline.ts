// Construiește clips.timeline (formatul din docs/02-plan.md, versiunea 1) din storyboard
// și din cadrele video găsite. Funcție pură: nu citește fișiere și nu rulează FFmpeg.
// Folosit de worker/src/handlers/montage-render.ts; citit de render.ts și de exportul Premiere.
import { AI_LABEL_TEXT, MUSIC_GAIN_DB, OUTPUT, TIMELINE_VERSION, TRANSITIONS } from './constants.ts';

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
  gain_db?: number;
}
export type TrackKind = 'video' | 'voice' | 'sfx' | 'music' | 'subtitles' | 'text' | 'label';
export interface Track { kind: TrackKind; items: TimelineItem[] }
export interface Timeline {
  version: number; width: number; height: number; fps: number;
  duration_s: number; tracks: Track[];
  overrides?: Record<string, unknown>;  // overrides-urile variantei (variants.ts), păstrate pentru refacere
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
 * Pune cadrele unul după altul, în ordinea sb.order (variante) sau după index.
 * Durata unui cadru = durata fișierului, tăiată la shot.duration_s dacă fișierul e mai lung.
 * Cadrele din storyboard fără video sunt sărite (montajul merge cu ce există).
 */
export function buildTimeline(sb: Storyboard, media: ShotMedia[], musicSrc?: string, musicDurationS?: number): Timeline {
  const byShot = new Map(media.map((m) => [m.shot_index, m]));
  const order = sb.order ? sb.order.map((index) => ({ index, duration_s: sb.shots.find((s) => s.index === index)?.duration_s }))
    : sb.shots.length ? [...sb.shots].sort((a, b) => a.index - b.index) : media.map((m) => ({ index: m.shot_index }));
  const video: TimelineItem[] = [], subtitles: TimelineItem[] = [], text: TimelineItem[] = [];
    let t = 0;
  for (const shot of order) {
    const m = byShot.get(shot.index);
    if (!m) continue;                                                    // cadru fără video: sărit
    const want = (shot as { duration_s?: number }).duration_s || m.duration_s;   // fără durată în storyboard: tot fișierul
    const d = r3(Math.min(m.duration_s, want));
    video.push({ src: m.src, start_s: r3(t), in_s: 0, duration_s: d, shot_index: shot.index, audio: m.has_audio });
    const full = sb.shots.find((s) => s.index === shot.index);
    const lines = (full?.dialogue ?? []).map((x) => x.line).filter(Boolean);
    if (lines.length) subtitles.push({ text: lines.join(' '), start_s: r3(t), duration_s: d, shot_index: shot.index });
    if (full?.on_screen_text) text.push({ text: full.on_screen_text, start_s: r3(t), duration_s: d, shot_index: shot.index });
    t += d;
  }
  if (!video.length) throw new Error('niciun cadru video pentru montaj');
  applyAudioCuts(video, sb, byShot);
  // J-cut-ul scurtează imaginea cadrului: pozițiile se recalculează
  t = 0;
  for (const v of video) { v.start_s = r3(t); t += v.duration_s; }
  const total = r3(t);
  realign(video, subtitles, text);

  const music: TimelineItem[] = [];
  if (musicSrc) {
    // drop-ul: secunda drop_s din piesă cade pe începutul cadrului drop_at_shot
    const dropAt = sb.music?.drop_at_shot !== undefined ? video.find((v) => v.shot_index === sb.music!.drop_at_shot)?.start_s : undefined;
    let inS = dropAt !== undefined && sb.music?.drop_s !== undefined ? Math.max(0, sb.music.drop_s - dropAt) : 0;
    if (musicDurationS !== undefined && inS >= musicDurationS) inS = 0;  // drop în afara piesei: de la început
    music.push({ src: musicSrc, start_s: 0, in_s: r3(inS), duration_s: total, gain_db: MUSIC_GAIN_DB });
  }

  return {
    version: TIMELINE_VERSION, width: OUTPUT.width, height: OUTPUT.height, fps: OUTPUT.fps, duration_s: total,
    tracks: [
      { kind: 'video', items: video },
      { kind: 'voice', items: [] },
      { kind: 'sfx', items: [] },
      { kind: 'music', items: music },
      { kind: 'subtitles', items: subtitles },
      { kind: 'text', items: text },
      { kind: 'label', items: [{ text: AI_LABEL_TEXT, start_s: 0, duration_s: total }] },
    ],
  };
}

/** Pista de un anumit fel (goală dacă lipsește). */
export const track = (tl: Timeline, kind: TrackKind): TimelineItem[] => tl.tracks.find((x) => x.kind === kind)?.items ?? [];

/**
 * J-cut și L-cut: mută sunetul unui cadru față de imaginea lui, păstrând buzele sincronizate
 * (imaginea și sunetul aceluiași fișier se iau din același punct al sursei).
 * Pozițiile audio sunt relative (start_s se fixează după ce imaginile sunt așezate).
 */
function applyAudioCuts(video: TimelineItem[], sb: Storyboard, media: Map<number, ShotMedia>): void {
  const { jCutS: J, lCutS: L, minShotS } = TRANSITIONS;
  // întâi tăieturile pe imagine (J-cut taie începutul imaginii cadrului nou)
  const kind = video.map((v) => sb.shots.find((s) => s.index === v.shot_index)?.cut_in?.type ?? 'hard');
  video.forEach((v, i) => { v.cut_in = kind[i]; });
  for (let i = 1; i < video.length; i++) {
    const cur = video[i];
    if (kind[i] === 'j_cut' && cur.audio && cur.duration_s - J >= minShotS) {
      cur.in_s = r3((cur.in_s ?? 0) + J);
      cur.duration_s = r3(cur.duration_s - J);
    }
  }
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
