// Transformă pistele de text din timeline (subtitrări, text pe ecran, eticheta AI) într-un
// fișier ASS pe care FFmpeg îl arde în imagine cu libass (rânduri împărțite automat, diacritice).
// Funcție pură; folosită de render.ts și premiere.ts. Stilurile vin din TEXT_STYLES; locul ales pentru un text (M2f) din TEXT_PLACES.
import { FONT, FONT_SERIF, HEADLINE, OUTPUT_TEXT, TEXT_PLACES, TEXT_STYLES, WORD_STYLES } from './constants.ts';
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
    `0,0,0,0,100,100,0,0,${border},${outline},0,${s.align},${s.marginH},${s.marginH},${s.marginV},1`;
}

/** Stilurile pe cuvinte (K1): Word (un cuvânt odată) și Kara (karaoke), centrate jos, cu contur gros. */
function wordStyleLines(): string[] {
  return (Object.entries(WORD_STYLES) as [string, (typeof WORD_STYLES)[keyof typeof WORD_STYLES]][]).map(([k, s]) =>
    `Style: ${k === 'word' ? 'Word' : 'Kara'},${FONT},${s.size},${s.primary},${s.secondary},&H00000000,&H73000000,0,0,0,0,100,100,0,0,1,6,0,2,90,90,${s.marginV},1`);
}

/** Stilurile Headline: Head (titlul de sus, aliniat jos deasupra imaginii) și HSub (subtitrările din banda de jos, aliniate sus). */
function headlineStyleLines(height: number): string[] {
  const h = HEADLINE;
  return [
    `Style: Head,${FONT},${h.titleSize},&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,2,${h.titleMarginH},${h.titleMarginH},${height - h.titleBottom},1`,
    `Style: HSub,${FONT},${h.subSize},${h.subColour},${h.subColour},&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,8,${h.subMarginH},${h.subMarginH},${h.subTop},1`,
  ];
}

/** Titlul Headline: *cuvântul-cheie* devine Instrument Serif italic, mai mare, albastru; restul rămâne Inter Tight. */
export function headlineText(t: string): string {
  const h = HEADLINE;
  return assText(t).replace(/\*([^*]+)\*/g, (_m, k: string) => `{\\fn${FONT_SERIF}\\i1\\fs${h.keySize}\\c${h.keyColour}&}${k}{\\fn${FONT}\\i0\\fs${h.titleSize}\\c&H00FFFFFF&}`);
}

/** Evenimentele unei subtitrări după stil: block = replica; word = câte un cuvânt; karaoke = replica cu \k pe fiecare cuvânt. */
export function subtitleEvents(it: TimelineItem, style: string | undefined): string[] {
  const end = it.start_s + it.duration_s;
  if (style === 'word' && it.words?.length) {
    return it.words.map((w, i) => {
      const to = Math.min(end, Math.max(w.e, it.words![i + 1]?.s ?? w.e));    // cuvântul stă până începe următorul
      return `Dialogue: 0,${assTime(w.s)},${assTime(to)},Word,,0,0,0,,${assText(w.w)}`;
    });
  }
  if (style === 'headline' && it.words?.length) {                       // bucăți de cel mult chunkWords cuvinte, în banda de jos
    const out: string[] = [];
    for (let i = 0; i < it.words.length; i += HEADLINE.chunkWords) {
      const ws = it.words.slice(i, i + HEADLINE.chunkWords), next = it.words[i + HEADLINE.chunkWords];
      const to = Math.min(end, Math.max(ws[ws.length - 1].e, next?.s ?? ws[ws.length - 1].e));
      out.push(`Dialogue: 0,${assTime(ws[0].s)},${assTime(to)},HSub,,0,0,0,,${assText(ws.map((w) => w.w).join(' '))}`);
    }
    return out;
  }
  if (style === 'karaoke' && it.words?.length) {
    let t = it.start_s, body = '';
    for (const w of it.words) {
      const gap = Math.max(0, Math.round((w.s - t) * 100)), dur = Math.max(1, Math.round((w.e - w.s) * 100));
      if (gap) body += `{\\k${gap}}`;                                  // pauza dinaintea cuvântului
      body += `{\\k${dur}}${assText(w.w)} `;
      t = w.e;
    }
    return [`Dialogue: 0,${assTime(it.start_s)},${assTime(end)},Kara,,0,0,0,,${body.trim()}`];
  }
  return [`Dialogue: 0,${assTime(it.start_s)},${assTime(end)},Sub,,0,0,0,,${assText(it.text ?? '')}`];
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
      if (kind === 'subtitles') { events.push(...subtitleEvents(it, tl.subtitle_style)); continue; }
      if (kind === 'text' && tl.layout === 'letterbox') {               // Headline: titlul sus, pe tot clipul
        events.push(`Dialogue: 0,${assTime(it.start_s)},${assTime(it.start_s + it.duration_s)},Head,,0,0,0,,${headlineText(it.text)}`);
        continue;
      }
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
    ...(Object.keys(STYLE_OF) as StyleName[]).map(styleLine), ...wordStyleLines(), ...headlineStyleLines(tl.height), '',
    '[Events]', 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
    ...events, '',
  ].join('\n');
}
