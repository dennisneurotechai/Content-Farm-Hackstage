// Teste pentru exportul Premiere: XML-ul (xmeml.ts) pe un timeline cunoscut, SRT-ul (srt.ts)
// și pachetul real (premiere.ts): cadre sintetice → ZIP cu proiect.xml, media/, PNG-uri transparente.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildTimeline } from '../src/timeline.ts';
import { buildXmeml, dbToLevel, xmlEscape } from '../src/xmeml.ts';
import { buildSrt, srtTime } from '../src/srt.ts';
import { exportPremiere, fetchScripts } from '../src/premiere.ts';

const TMP = fileURLToPath(new URL('../tmp/premiere-test/', import.meta.url));
const ff = (...a: string[]) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...a]);

/** Timeline-ul de probă: 2 cadre cu J-cut pe al doilea, muzică, text și subtitrare. */
const sample = () => buildTimeline(
  { shots: [{ index: 1, duration_s: 3, on_screen_text: 'EVADAREA & co' }, { index: 2, duration_s: 3, cut_in: { type: 'j_cut' }, dialogue: [{ line: 'La mare.' }] }],
    music: { drop_at_shot: 2, drop_s: 10 } },
  [{ shot_index: 1, src: 'scripts/x/shot-1/v.mp4', duration_s: 3.3, has_audio: true }, { shot_index: 2, src: 'scripts/x/shot-2/v.mp4', duration_s: 3.3, has_audio: true }],
  'music/piesa.mp3', 60);

const FILES = {
  'scripts/x/shot-1/v.mp4': { name: 'cadru-1.mp4', duration_s: 3.3, video: true, audio: true },
  'scripts/x/shot-2/v.mp4': { name: 'cadru-2.mp4', duration_s: 3.3, video: true, audio: true },
  'music/piesa.mp3': { name: 'muzica.mp3', duration_s: 60, video: false, audio: true },
  'overlay:t': { name: 'text-1.png', duration_s: 3, video: true, audio: false, still: true },
};

test('xmeml: cadre pe V1, textul pe V2, sunetul decalat de J-cut pe A1, muzica cu nivel pe A2', () => {
  const tl = sample();
  const xml = buildXmeml(tl, FILES, [{ kind: 'text', file: 'overlay:t', start_s: 0, duration_s: 3 }], 'Evadare <A>');
  assert.match(xml, /^<\?xml version="1.0" encoding="UTF-8"\?>\n<!DOCTYPE xmeml>\n<xmeml version="4">/);
  assert.match(xml, /<name>Evadare &lt;A&gt;<\/name><duration>165<\/duration>/);           // 5,5 s × 30
  const [v, a] = xml.split('<audio><numOutputChannels>');
  // V1: cadrul 2 începe la 90, intră în sursă la 24 (0,3 s sărite + 0,5 s tăiate de J-cut), ține 75 de cadre
  assert.match(v, /<start>90<\/start><end>165<\/end><in>24<\/in><out>99<\/out>/);
  assert.equal((v.match(/<track>/g) ?? []).length, 2);
  // A1: sunetul cadrului 2 intră la 75 (cu 0,5 s înainte), din sursa de la 9 (0,3 s)
  assert.match(a, /<start>75<\/start><end>165<\/end><in>9<\/in><out>99<\/out>/);
  // A2: muzica de la 10 s - 3 s = 7 s (drop pe cadrul 2), nivelul -14 dB
  assert.match(a, new RegExp(`<in>210</in><out>375</out>.*<value>${dbToLevel(-14)}</value>`));
  // fiecare fișier descris o singură dată (pathurl relativ la media/), apoi doar referit
  assert.equal((xml.match(/<pathurl>media\/cadru-2\.mp4<\/pathurl>/g) ?? []).length, 1);
  assert.match(xml, /<file id="file-2"\/>/);
});

test('xmeml: fișier lipsă = eroare clară; escape și nivel', () => {
  assert.throws(() => buildXmeml(sample(), {}, [], 'x'), /lipsește fișierul/);
  assert.equal(xmlEscape('a&b<"c">'), 'a&amp;b&lt;&quot;c&quot;&gt;');
  assert.equal(dbToLevel(0), 1);
  assert.equal(dbToLevel(-14), 0.19953);
});

test('srt: timpi și subtitrările cadrelor', () => {
  assert.equal(srtTime(3723.456), '01:02:03,456');
  assert.equal(buildSrt(sample()), '1\n00:00:03,000 --> 00:00:05,500\nLa mare.\n');
  assert.equal(buildSrt({ ...sample(), tracks: [] }), null);
});

test('pachetul real: ZIP cu proiect.xml valid, media/ cu cadre, muzică și PNG-uri transparente', async () => {
  rmSync(TMP, { recursive: true, force: true }); mkdirSync(TMP, { recursive: true });
  ff('-f', 'lavfi', '-i', 'testsrc2=s=1080x1920:r=30:d=3', '-f', 'lavfi', '-i', 'sine=f=440:d=3', '-shortest', `${TMP}a.mp4`);
  ff('-f', 'lavfi', '-i', 'testsrc2=s=1080x1920:r=30:d=3', '-f', 'lavfi', '-i', 'sine=f=660:d=3', '-shortest', `${TMP}b.mp4`);
  ff('-f', 'lavfi', '-i', 'sine=f=220:d=60', `${TMP}m.mp3`);
  const zip = await exportPremiere(sample(), { 'scripts/x/shot-1/v.mp4': `${TMP}a.mp4`, 'scripts/x/shot-2/v.mp4': `${TMP}b.mp4`, 'music/piesa.mp3': `${TMP}m.mp3` },
    TMP, 'Evadare A');
  const list = execFileSync('unzip', ['-Z1', zip]).toString().trim().split('\n').sort();
  assert.deepEqual(list, ['premiere/', 'premiere/CITESTE.txt', 'premiere/media/', 'premiere/media/cadru-1.mp4', 'premiere/media/cadru-2.mp4',
    'premiere/media/eticheta-ai-1.png', 'premiere/media/muzica.mp3', 'premiere/media/subtitrare-1.png', 'premiere/media/text-1.png',
    'premiere/proiect.xml', 'premiere/subtitrari.srt']);
  // XML bine format (parserul din Python, prezent pe lab; aruncă la orice eroare de structură)
  execFileSync('python3', ['-I', '-c', 'import sys, xml.dom.minidom as m; m.parse(sys.argv[1])', `${TMP}premiere/proiect.xml`]);
  const png = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height,pix_fmt', '-of', 'csv=p=0', `${TMP}premiere/media/eticheta-ai-1.png`]).toString().trim();
  assert.equal(png, '1080,1920,rgba');
  // transparent în afara textului: colțul stânga-jos are alfa 0; textul are pixeli opaci
  const alpha = execFileSync('ffmpeg', ['-v', 'error', '-i', `${TMP}premiere/media/eticheta-ai-1.png`, '-vf', 'alphaextract,format=gray', '-f', 'rawvideo', '-'], { maxBuffer: 8 * 1024 * 1024 });
  assert.equal(alpha[1080 * 1919], 0);
  assert.ok(alpha.some((x) => x > 200));
});

test('fetchScripts: sh și ps1 descarcă fiecare fișier în media/, cu ghilimelele scăpate; LINKURI.txt are numele și URL-ul', () => {
  const f = fetchScripts([{ name: 'cadru-1.mp4', url: 'https://x.test/a.mp4' }, { name: "it's.mp3", url: 'https://x.test/b.mp3' }]);
  assert.match(f.sh, /curl -fL --retry 3 -o 'media\/cadru-1\.mp4' 'https:\/\/x\.test\/a\.mp4'/);
  assert.ok(f.sh.includes(`'media/it'\\''s.mp3'`));
  assert.match(f.ps1, /Invoke-WebRequest -Uri 'https:\/\/x\.test\/b\.mp3' -OutFile 'media\/it''s\.mp3'/);
  assert.equal(f.list, 'media/cadru-1.mp4\thttps://x.test/a.mp4\nmedia/it\'s.mp3\thttps://x.test/b.mp3\n');
});
