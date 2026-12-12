// Pachetul pentru Premiere Pro: un folder (arhivat ZIP) cu proiect.xml (Final Cut Pro 7, xmeml.ts),
// media/ (cadrele, muzica, textele ca PNG transparente), subtitrari.srt și CITESTE.txt.
// Folosit de worker/src/handlers/montage-export.ts. Rulează FFmpeg (PNG-urile) și zip; nu știe de Supabase.
import { execFile } from 'node:child_process';
import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import { promisify } from 'node:util';
import { PREMIERE } from './constants.ts';
import { buildAss } from './ass.ts';
import { buildSrt } from './srt.ts';
import { probe } from './probe.ts';
import { track, type Timeline, type TimelineItem, type TrackKind } from './timeline.ts';
import { buildXmeml, type Overlay, type XmlFile } from './xmeml.ts';

const run = promisify(execFile);
const OVERLAY_KINDS: Overlay['kind'][] = ['text', 'subtitles', 'label'];

/** Instrucțiunile din arhivă, pentru omul care deschide proiectul. */
const README = (name: string, linked = false) => [
  `Proiect Premiere Pro: ${name}`,
  '',
  ...(linked ? [`0. Video-urile nu sunt în arhivă (limita de 50 MB): rulează ${PREMIERE.fetchSh} (Mac / Linux) sau ${PREMIERE.fetchPs1} (Windows)`,
    `   din acest folder; le descarcă în ${PREMIERE.mediaDir}/. Linkurile publice sunt și în ${PREMIERE.linksName}.`] : []),
  `1. Dezarhivează tot folderul (${PREMIERE.xmlName} trebuie să stea lângă folderul ${PREMIERE.mediaDir}/).`,
  `2. În Premiere Pro: File > Import și alegi ${PREMIERE.xmlName}. Secvența e verticală, 1080x1920, 30 fps.`,
  `3. Dacă Premiere cere „Link Media”, arăți folderul ${PREMIERE.mediaDir}/: restul fișierelor se leagă singure.`,
  '',
  'Pistele: V1 cadrele, V2 textul pe ecran, V3 subtitrările, V4 eticheta AI (obligatorie, nu o scoate);',
  'A1 sunetul cadrelor (cu J-cut / L-cut și nivelul fiecăruia), A2 efectele sonore, A3 muzica (nivelul deja coborât).',
  'Patul de ambient, ducking-ul muzicii și normalizarea la -14 LUFS sunt doar în MP4-ul randat; în Premiere le refaci din Essential Sound.',
  `Subtitrările sunt și în ${PREMIERE.srtName} (File > Import le pune ca Captions).`,
  '',
].join('\n');

/** Imaginea PNG transparentă a unui text, cu stilul lui din montaj (același ASS, același font). */
async function textPng(tl: Timeline, kind: Overlay['kind'], item: TimelineItem, out: string, workDir: string): Promise<void> {
  // același loc pe ecran ca în montaj (M2f)
  const one: Timeline = { ...tl, duration_s: 1, tracks: [{ kind: kind as TrackKind, items: [{ text: item.text, place: item.place, start_s: 0, duration_s: 1 }] }] };
  const assFile = join(workDir, `${basename(out)}.ass`);       // ASS-ul ajutător stă în afara pachetului
  await writeFile(assFile, buildAss(one)!, 'utf8');
  await run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', `color=c=black@0:s=${tl.width}x${tl.height}:d=1,format=rgba`,
    '-vf', `ass='${assFile.replace(/[\\':]/g, '\\$&')}':alpha=1`, '-frames:v', '1', out], { cwd: workDir });
}

/**
 * Construiește pachetul în workDir/<folder>/ și îl arhivează în workDir/<folder>.zip.
 * local: calea de pe disc pentru fiecare src din timeline (cadre, muzică).
 */
/** Scripturile care descarcă media în folderul media/ (exportul cu linkuri): sh pentru Mac / Linux, ps1 pentru Windows. */
export function fetchScripts(links: { name: string; url: string }[]): { sh: string; ps1: string; list: string } {
  const q = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
  return {
    sh: ['#!/bin/sh', '# Descarcă video-urile proiectului lângă XML (Content Farm, export Premiere cu linkuri).', 'cd "$(dirname "$0")" || exit 1',
      `mkdir -p ${PREMIERE.mediaDir}`, ...links.map((l) => `curl -fL --retry 3 -o ${q(`${PREMIERE.mediaDir}/${l.name}`)} ${q(l.url)} || exit 1`), 'echo gata', ''].join('\n'),
    ps1: ['# Descarcă video-urile proiectului lângă XML (Content Farm, export Premiere cu linkuri).', 'Set-Location $PSScriptRoot',
      `New-Item -ItemType Directory -Force -Path ${PREMIERE.mediaDir} | Out-Null`,
      ...links.map((l) => `Invoke-WebRequest -Uri '${l.url.replace(/'/g, "''")}' -OutFile '${PREMIERE.mediaDir}/${l.name.replace(/'/g, "''")}'`), 'Write-Host gata', ''].join('\r\n'),
    list: links.map((l) => `${PREMIERE.mediaDir}/${l.name}\t${l.url}`).join('\n') + '\n',
  };
}

/**
 * Pachetul Premiere: XML + PNG-urile textelor + SRT. links (src → URL public): fișierele acelea NU intră în arhivă
 * (limita de 50 MB a bucket-ului); arhiva primește scripturile care le descarcă în media/, la aceleași nume din XML.
 */
export async function exportPremiere(tl: Timeline, local: Record<string, string>, workDir: string, name: string, folder = 'premiere',
  links?: Record<string, string>): Promise<string> {
  const root = join(workDir, folder), mediaDir = join(root, PREMIERE.mediaDir);
  await mkdir(mediaDir, { recursive: true });
  const files: Record<string, XmlFile> = {};
  const remote: { name: string; url: string }[] = [];

  // cadrele și muzica: copiate cu nume clare (cadru-1.mp4, muzica.mp3)
  const sources: [string, string][] = [
    ...track(tl, 'video').map((v) => [v.src!, v.card ? 'card-final' : `cadru-${v.shot_index}`] as [string, string]),
    ...track(tl, 'sfx').map((x) => [x.src!, `efect-${x.shot_index}`] as [string, string]),
    ...track(tl, 'music').map((m, i) => [m.src!, i ? `muzica-${i + 1}` : 'muzica'] as [string, string]),
  ];
  for (const [src, base] of sources) {
    if (files[src]) continue;
    const from = local[src];
    if (!from) throw new Error(`export: fișierul pentru ${src} nu e descărcat`);
    const fname = `${base}${extname(from) || '.mp4'}`;
    if (links?.[src]) remote.push({ name: fname, url: links[src] });     // doar linkul, fișierul se descarcă de omul cu Premiere
    else await copyFile(from, join(mediaDir, fname));
    const p = await probe(from);
    files[src] = { name: fname, duration_s: p.duration_s, video: p.has_video, audio: p.has_audio };
  }

  // textele: câte un PNG transparent pe fiecare bucată
  const overlays: Overlay[] = [];
  for (const kind of OVERLAY_KINDS) {
    let n = 0;
    for (const it of track(tl, kind as TrackKind)) {
      if (!it.text?.trim()) continue;
      const fname = `${kind === 'text' ? 'text' : kind === 'subtitles' ? 'subtitrare' : 'eticheta-ai'}-${++n}.png`;
      await textPng(tl, kind, it, join(mediaDir, fname), workDir);
      const key = `overlay:${fname}`;
      files[key] = { name: fname, duration_s: it.duration_s, video: true, audio: false, still: true };
      overlays.push({ kind, file: key, start_s: it.start_s, duration_s: it.duration_s });
    }
  }

  await writeFile(join(root, PREMIERE.xmlName), buildXmeml(tl, files, overlays, name), 'utf8');
  const srt = buildSrt(tl);
  if (srt) await writeFile(join(root, PREMIERE.srtName), srt, 'utf8');
  await writeFile(join(root, PREMIERE.readmeName), README(name, remote.length > 0), 'utf8');
  if (remote.length) {
    const f = fetchScripts(remote);
    await writeFile(join(root, PREMIERE.fetchSh), f.sh, { encoding: 'utf8', mode: 0o755 });
    await writeFile(join(root, PREMIERE.fetchPs1), f.ps1, 'utf8');
    await writeFile(join(root, PREMIERE.linksName), f.list, 'utf8');
  }
  const zip = join(workDir, `${folder}.zip`);
  await run('zip', ['-q', '-r', '-X', zip, folder], { cwd: workDir });
  return zip;
}
