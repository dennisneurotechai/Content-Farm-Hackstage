// Subtitrările din timeline ca fișier SRT (Premiere le importă ca pistă de Captions).
// Funcție pură; folosită de premiere.ts.
import { track, type Timeline } from './timeline.ts';

/** Timp SRT: hh:mm:ss,mmm */
export function srtTime(s: number): string {
  const ms = Math.round(s * 1000);
  const p = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
}

/** Fișierul SRT; null dacă nu există subtitrări. */
export function buildSrt(tl: Timeline): string | null {
  const items = track(tl, 'subtitles').filter((x) => x.text?.trim());
  if (!items.length) return null;
  return items.map((x, i) => `${i + 1}\n${srtTime(x.start_s)} --> ${srtTime(x.start_s + x.duration_s)}\n${x.text!.trim()}\n`).join('\n');
}
