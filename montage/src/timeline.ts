// Construiește clips.timeline (formatul din docs/02-plan.md, versiunea 1) din storyboard
// și din cadrele video găsite. Funcție pură: nu citește fișiere și nu rulează FFmpeg.
// Folosit de worker/src/handlers/montage-render.ts; citit de render.ts și de exportul Premiere.
import { AI_LABEL_TEXT, MUSIC_GAIN_DB, OUTPUT, TIMELINE_VERSION } from './constants.ts';

export interface TimelineItem {
  src?: string;                    // calea din bucket-ul media sau URL
  text?: string;                   // pentru subtitrări, text pe ecran, etichetă
  start_s: number;                 // poziția pe axa clipului
  in_s?: number;                   // de unde se ia din sursă
  duration_s: number;
  shot_index?: number;
  audio?: boolean;                 // video: sunetul nativ intră în mixaj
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
  shots: { index: number; duration_s?: number; dialogue?: { line: string }[]; on_screen_text?: string }[];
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
  const shotStart = new Map<number, number>();
  let t = 0;
  for (const shot of order) {
    const m = byShot.get(shot.index);
    if (!m) continue;                                                    // cadru fără video: sărit
    const want = (shot as { duration_s?: number }).duration_s || m.duration_s;   // fără durată în storyboard: tot fișierul
    const d = r3(Math.min(m.duration_s, want));
    shotStart.set(shot.index, t);
    video.push({ src: m.src, start_s: r3(t), in_s: 0, duration_s: d, shot_index: shot.index, audio: m.has_audio });
    const full = sb.shots.find((s) => s.index === shot.index);
    const lines = (full?.dialogue ?? []).map((x) => x.line).filter(Boolean);
    if (lines.length) subtitles.push({ text: lines.join(' '), start_s: r3(t), duration_s: d });
    if (full?.on_screen_text) text.push({ text: full.on_screen_text, start_s: r3(t), duration_s: d });
    t += d;
  }
  if (!video.length) throw new Error('niciun cadru video pentru montaj');
  const total = r3(t);

  const music: TimelineItem[] = [];
  if (musicSrc) {
    // drop-ul: secunda drop_s din piesă cade pe începutul cadrului drop_at_shot
    const dropAt = sb.music?.drop_at_shot !== undefined ? shotStart.get(sb.music.drop_at_shot) : undefined;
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
