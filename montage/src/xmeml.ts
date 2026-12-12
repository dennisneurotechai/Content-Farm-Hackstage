// Exportul pentru Premiere Pro: transformă clips.timeline (docs/02-plan.md) în XML Final Cut Pro 7 (xmeml).
// Funcție pură: primește timeline-ul, fișierele (nume și durate) și imaginile cu texte; nu citește disc.
// Folosită de premiere.ts. Pistele: V1 cadrele, V2 textul pe ecran, V3 subtitrările, V4 eticheta AI;
// A1 sunetul cadrelor (decalat la J-cut / L-cut), A2 muzica, cu nivelul în decibeli.
import { PREMIERE } from './constants.ts';
import { track, type Timeline, type TimelineItem } from './timeline.ts';

/** Un fișier din proiect: numele din folderul media/, durata, ce conține. */
export interface XmlFile { name: string; duration_s: number; video: boolean; audio: boolean; still?: boolean }
/** O imagine cu text (PNG transparent) pusă pe o pistă video deasupra cadrelor. */
export interface Overlay { kind: 'text' | 'subtitles' | 'label'; file: string; start_s: number; duration_s: number }

/** Escape pentru textul din XML. */
export const xmlEscape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Nivelul audio FCP7 („Audio Levels”) e un factor liniar: dB → 10^(dB/20). */
export const dbToLevel = (db: number) => Math.round(10 ** (db / 20) * 100000) / 100000;

/** Ordinea pistelor video cu texte (de jos în sus, peste V1). */
const OVERLAY_TRACKS: Overlay['kind'][] = ['text', 'subtitles', 'label'];

/**
 * XML-ul complet. files: pentru fiecare src din timeline (și fiecare imagine cu text), fișierul lui.
 * name: numele secvenței din Premiere.
 */
export function buildXmeml(tl: Timeline, files: Record<string, XmlFile>, overlays: Overlay[], name: string): string {
  const fr = (s: number) => Math.round(s * tl.fps);                 // secunde → cadre
  const rate = `<rate><timebase>${tl.fps}</timebase><ntsc>FALSE</ntsc></rate>`;
  const fileIds = new Map<string, string>();                         // fișierul se descrie complet o singură dată, apoi doar id-ul
  let clipN = 0;

  /** Elementul <file>: complet la prima apariție, referință după. */
  const fileEl = (src: string): string => {
    const f = files[src];
    if (!f) throw new Error(`export: lipsește fișierul pentru ${src}`);
    const known = fileIds.get(src);
    if (known) return `<file id="${known}"/>`;
    const id = `file-${fileIds.size + 1}`;
    fileIds.set(src, id);
    const media = [
      f.video ? `<video><samplecharacteristics>${rate}<width>${tl.width}</width><height>${tl.height}</height>` +
        `<pixelaspectratio>square</pixelaspectratio></samplecharacteristics></video>` : '',
      f.audio ? `<audio><samplecharacteristics><depth>16</depth><samplerate>48000</samplerate></samplecharacteristics>` +
        `<channelcount>2</channelcount></audio>` : '',
    ].join('');
    return `<file id="${id}"><name>${xmlEscape(f.name)}</name>` +
      `<pathurl>${xmlEscape(`${PREMIERE.mediaDir}/${encodeURIComponent(f.name)}`)}</pathurl>` +
      `${rate}<duration>${fr(f.duration_s)}</duration><media>${media}</media></file>`;
  };

  /** Un clipitem: start/end pe axă, in/out în sursă (cadre); gain opțional pentru audio. */
  const clipItem = (src: string, start_s: number, in_s: number, dur_s: number, audio: boolean, gainDb?: number): string => {
    const f = files[src];
    const start = fr(start_s), end = start + fr(dur_s), inF = fr(in_s);
    const filter = gainDb === undefined ? '' :
      '<filter><effect><name>Audio Levels</name><effectid>audiolevels</effectid><effectcategory>audiolevels</effectcategory>' +
      '<effecttype>audiolevels</effecttype><mediatype>audio</mediatype><parameter><parameterid>level</parameterid>' +
      `<name>Level</name><valuemin>0</valuemin><valuemax>3.98109</valuemax><value>${dbToLevel(gainDb)}</value></parameter></effect></filter>`;
    return `<clipitem id="clipitem-${++clipN}"><name>${xmlEscape(f?.name ?? src)}</name><enabled>TRUE</enabled>` +
      `<duration>${fr(f?.duration_s ?? dur_s)}</duration>${rate}<start>${start}</start><end>${end}</end>` +
      `<in>${inF}</in><out>${inF + fr(dur_s)}</out>${fileEl(src)}` +
      (audio ? '<sourcetrack><mediatype>audio</mediatype><trackindex>1</trackindex></sourcetrack>' : '') +
      `${filter}</clipitem>`;
  };

  const video = track(tl, 'video');
  const vTracks = [
    video.map((v) => clipItem(v.src!, v.start_s, v.in_s ?? 0, v.duration_s, false)),
    ...OVERLAY_TRACKS.map((k) => overlays.filter((o) => o.kind === k).map((o) => clipItem(o.file, o.start_s, 0, o.duration_s, false))),
  ].filter((t, i) => i === 0 || t.length);
  const shotAudio = video.filter((v) => v.audio).map((v: TimelineItem) =>
    clipItem(v.src!, v.audio_start_s ?? v.start_s, v.audio_in_s ?? v.in_s ?? 0, v.audio_duration_s ?? v.duration_s, true, v.gain_db));
  const music = track(tl, 'music').map((m) => clipItem(m.src!, m.start_s, m.in_s ?? 0, m.duration_s, true, m.gain_db ?? 0));
  const sfx = track(tl, 'sfx').map((x) => clipItem(x.src!, x.start_s, x.in_s ?? 0, x.duration_s, true, x.gain_db ?? 0));
  const aTracks = [shotAudio, sfx, music].filter((t) => t.length);

  const fmtV = `<format><samplecharacteristics>${rate}<width>${tl.width}</width><height>${tl.height}</height>` +
    '<pixelaspectratio>square</pixelaspectratio><fielddominance>none</fielddominance></samplecharacteristics></format>';
  const fmtA = '<format><samplecharacteristics><depth>16</depth><samplerate>48000</samplerate></samplecharacteristics></format>';
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE xmeml>',
    `<xmeml version="${PREMIERE.xmemlVersion}">`,
    `<sequence id="sequence-1"><name>${xmlEscape(name)}</name><duration>${fr(tl.duration_s)}</duration>${rate}`,
    `<timecode>${rate}<string>00:00:00:00</string><frame>0</frame><displayformat>NDF</displayformat></timecode>`,
    '<media>',
    `<video>${fmtV}`, ...vTracks.map((t) => `<track>${t.join('')}</track>`), '</video>',
    `<audio><numOutputChannels>2</numOutputChannels>${fmtA}`, ...aTracks.map((t) => `<track>${t.join('')}</track>`), '</audio>',
    '</media>',
    '</sequence>',
    '</xmeml>',
    '',
  ].join('\n');
}
