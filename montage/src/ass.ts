// Transformă pistele de text din timeline (subtitrări, text pe ecran, eticheta AI) într-un
// fișier ASS pe care FFmpeg îl arde în imagine cu libass (rânduri împărțite automat, diacritice).
// Funcție pură; folosită de render.ts și premiere.ts. Stilurile vin din TEXT_STYLES; locul ales pentru un text (M2f) din TEXT_PLACES.
import { FONT, OUTPUT_TEXT, TEXT_PLACES, TEXT_STYLES } from './constants.ts';
import { track, type Timeline, type TimelineItem, type TrackKind } from './timeline.ts';

type StyleName = keyof typeof TEXT_STYLES;
const STYLE_OF: Record<StyleName, string> = { subtitles: 'Sub', text: 'Text', label: 'Label' };

/** Timp ASS: h:mm:ss.cc */
export function assTime(s: number): string {
  const cs = Math.round(s * 100);
  const h = Math.floor(cs / 360000), m = Math.floor((cs % 360000) / 6000), sec = Math.floor((cs % 6000) / 100), c = cs % 100;
  return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}.${String(c).padStart(2, '0')}`;
}

/** Textul unui eveniment: fără acolade (ar fi taguri ASS), \ dublat, rândurile noi ca \N. */
export const assText = (t: string) => t.replace(/\\/g, '\\\\').replace(/[{}]/g, '').replace(/\r?\n/g, '\\N');

/** Linia de stil ASS: alb, contur negru; cu box = fundal negru semitransparent (BorderStyle 3). */
function styleLine(name: StyleName): string {
  const s = TEXT_STYLES[name];
  const border = s.box ? 3 : 1, outline = s.box ? OUTPUT_TEXT.boxPad : 5;
  // Name, Fontname, Fontsize, Primary, Secondary, Outline, Back, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY,
  // Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
  return `Style: ${STYLE_OF[name]},${FONT},${s.size},&H00FFFFFF,&H00FFFFFF,${s.box ? '&H73000000' : '&H00000000'},&H73000000,` +
    `${s.bold ? -1 : 0},0,0,0,100,100,0,0,${border},${outline},0,${s.align},${s.marginH},${s.marginH},${s.marginV},1`;
}

/** Alinierea și marginea verticală ale unui eveniment, după locul ales (lipsă = stilul pistei). */
export function placement(it: TimelineItem): { tag: string; marginV: number } {
  if (!it.place) return { tag: '', marginV: 0 };                        // 0 = marginea din stil
  if (it.place === 'center') return { tag: '{\\an5}', marginV: 0 };
  const p = TEXT_PLACES[it.place];
  return { tag: `{\\an${p.align}}`, marginV: p.marginV };
}

/** Fișierul ASS complet pentru timeline; null dacă nu există niciun text de afișat. */
export function buildAss(tl: Timeline): string | null {
  const events: string[] = [];
  for (const kind of Object.keys(STYLE_OF) as StyleName[]) {
    for (const it of track(tl, kind as TrackKind)) {
      if (!it.text?.trim()) continue;
      const { tag, marginV } = placement(it);
      events.push(`Dialogue: 0,${assTime(it.start_s)},${assTime(it.start_s + it.duration_s)},${STYLE_OF[kind]},,0,0,${marginV},,${tag}${assText(it.text)}`);
    }
  }
  if (!events.length) return null;
  return [
    '[Script Info]', 'ScriptType: v4.00+', `PlayResX: ${tl.width}`, `PlayResY: ${tl.height}`, 'WrapStyle: 0', 'ScaledBorderAndShadow: yes', '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ' +
      'ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    ...(Object.keys(STYLE_OF) as StyleName[]).map(styleLine), '',
    '[Events]', 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
    ...events, '',
  ].join('\n');
}
