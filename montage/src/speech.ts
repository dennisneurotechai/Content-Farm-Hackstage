// Subtitrările pe vorbirea reală (M2e): din transcrierea unui cadru (py/analyze.py transcribe, timpi în fișierul sursă)
// face evenimente de subtitrare pe axa clipului, o replică pe eveniment, cel mult SUBS.maxLines rânduri.
// Funcții pure; folosite de buildTimeline.
import { CHAR_WIDTH, OUTPUT, SUBS, TEXT_STYLES } from './constants.ts';

/** Un cuvânt și o replică (segment Whisper), cu timpii în fișierul sursă al cadrului. */
export interface Word { w: string; s: number; e: number }
export interface Segment { text: string; s: number; e: number; words?: Word[] }
/** Transcrierea unui cadru. */
export interface Speech { text: string; segments: Segment[] }

/** Un eveniment de subtitrare pe axa clipului. */
export interface SubEvent { text: string; start_s: number; end_s: number; words?: Word[] }   // words: pe axa clipului

const r3 = (n: number) => Math.round(n * 1000) / 1000;
/** Câte caractere încap pe un rând de subtitrare, la lățimea utilă și mărimea fontului (estimare cu CHAR_WIDTH). */
export const charsPerLine = Math.floor((OUTPUT.width - 2 * TEXT_STYLES.subtitles.marginH) / (TEXT_STYLES.subtitles.size * CHAR_WIDTH));
/** Cel mult atâtea caractere într-un eveniment de subtitrare. */
export const maxChars = SUBS.maxLines * charsPerLine;

/** Împarte o replică lungă în bucăți de cel mult maxChars, după cuvinte, cu timpii cuvintelor. */
export function splitSegment(seg: Segment): Segment[] {
  if (seg.text.length <= maxChars || !seg.words?.length) return [seg];
  const out: Segment[] = [];
  let cur: Word[] = [];
  const flush = () => { if (cur.length) out.push({ text: cur.map((w) => w.w).join(' '), s: cur[0].s, e: cur[cur.length - 1].e, words: cur }); cur = []; };
  for (const w of seg.words) {
    if (cur.length && [...cur, w].map((x) => x.w).join(' ').length > maxChars) flush();
    cur.push(w);
  }
  flush();
  return out;
}

/**
 * Evenimentele unui cadru: timpul din sursă t devine clipStart + (t - srcIn), tăiat la fereastra în care se aude sunetul cadrului.
 * Replicile rămase sub SUBS.minEventS se sar.
 */
export function speechEvents(speech: Speech, srcIn: number, clipStart: number, duration: number): SubEvent[] {
  const out: SubEvent[] = [];
  for (const seg of speech.segments.flatMap(splitSegment)) {
    const a = Math.max(clipStart, clipStart + seg.s - srcIn), b = Math.min(clipStart + duration, clipStart + seg.e - srcIn);
    if (b - a < SUBS.minEventS || !seg.text.trim()) continue;
    const words = seg.words?.map((w) => ({ w: w.w, s: r3(Math.max(a, clipStart + w.s - srcIn)), e: r3(Math.min(b, clipStart + w.e - srcIn)) })).filter((w) => w.e > w.s);
    out.push({ text: seg.text.trim(), start_s: r3(a), end_s: r3(b), ...(words?.length && { words }) });
  }
  return out;
}

/** O singură replică pe ecran: un eveniment se termină cel târziu când începe următorul. */
export function noOverlap(events: SubEvent[]): SubEvent[] {
  const sorted = [...events].sort((x, y) => x.start_s - y.start_s);
  sorted.forEach((e, i) => { const n = sorted[i + 1]; if (n && e.end_s > n.start_s) e.end_s = n.start_s; });
  return sorted.filter((e) => e.end_s - e.start_s >= SUBS.minEventS);
}

/** Textul rostit efectiv în fereastra [srcIn, srcIn + duration) a sursei (cuvintele care încep acolo). */
export function spokenIn(speech: Speech, srcIn: number, duration: number): string {
  const words = speech.segments.flatMap((s) => s.words ?? []);
  if (!words.length) return speech.segments.filter((s) => s.s < srcIn + duration && s.e > srcIn).map((s) => s.text).join(' ').trim();
  return words.filter((w) => w.s >= srcIn - 0.05 && w.s < srcIn + duration).map((w) => w.w).join(' ').trim();
}

/** Primul și ultimul moment cu vorbire în sursă; undefined dacă nu se vorbește. */
export function speechSpan(speech: Speech): [number, number] | undefined {
  if (!speech.segments.length) return undefined;
  return [Math.min(...speech.segments.map((s) => s.s)), Math.max(...speech.segments.map((s) => s.e))];
}
