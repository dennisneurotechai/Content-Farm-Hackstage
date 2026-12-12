// Test real de randare: trei cadre sintetice neuniforme (16:9 la 25 fps cu sunet, 9:16 mic fără sunet,
// 1080x1920 la 60 fps mai lung decât cere storyboard-ul) plus o muzică mai scurtă decât clipul.
// Verifică ieșirea cu ffprobe și salvează un cadru PNG pentru verificarea vizuală a etichetei.
// Al doilea test: sunetul (M2d) măsurat pe ieșire: loudness integrat, vârf, nivelul fiecărui cadru.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildTimeline, track } from '../src/timeline.ts';
import { analyzeShotAudio } from '../src/shot-audio.ts';
import { measure, measureSegments } from '../src/loudness.ts';
import { probe } from '../src/probe.ts';
import { loudnormFilter, render } from '../src/render.ts';
import { MAX_UPLOAD_BYTES, SOUND } from '../src/constants.ts';

const TMP = fileURLToPath(new URL('../tmp/render-test/', import.meta.url));
const ff = (...a: string[]) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...a]);

test('randează MP4 1080x1920 30 fps cu sunet din cadre neuniforme', async () => {
  rmSync(TMP, { recursive: true, force: true }); mkdirSync(TMP, { recursive: true });
  ff('-f', 'lavfi', '-i', 'testsrc2=s=1920x1080:r=25:d=3', '-f', 'lavfi', '-i', 'sine=f=440:d=3', '-shortest', `${TMP}s1.mp4`);
  ff('-f', 'lavfi', '-i', 'testsrc=s=720x1280:r=24:d=2.5', `${TMP}s2.mp4`);
  ff('-f', 'lavfi', '-i', 'testsrc2=s=1080x1920:r=60:d=4', '-f', 'lavfi', '-i', 'sine=f=660:d=4', '-shortest', `${TMP}s3.mp4`);
  ff('-f', 'lavfi', '-i', 'sine=f=220:d=2', `${TMP}music.mp3`);

  const media = [];
  for (const [i, n] of [[1, 's1'], [2, 's2'], [3, 's3']] as const) {
    const p = await probe(`${TMP}${n}.mp4`);
    media.push({ shot_index: i, src: `scripts/x/shot-${i}/${n}.mp4`, duration_s: p.duration_s, has_audio: p.has_audio });
  }
  assert.equal(media[1].has_audio, false);
  const tl = buildTimeline({ shots: [{ index: 1, dialogue: [{ line: 'Planul e pe mine. Ieșim diseară, prin tunelul din spatele celulei.' }] },
    { index: 2, on_screen_text: 'EVADAREA', dialogue: [{ line: 'Țineți-vă după mine!' }] }, { index: 3, duration_s: 3, cut_in: { type: 'j_cut' } }] }, media, 'music/m.mp3', 2);
  const local = Object.fromEntries(media.map((m, i) => [m.src, `${TMP}s${i + 1}.mp4`]));
  local['music/m.mp3'] = `${TMP}music.mp3`;

  await render(tl, local, `${TMP}out.mp4`, TMP);

  const out = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries',
    'stream=codec_type,codec_name,width,height,r_frame_rate,sample_rate:format=duration', '-of', 'json', `${TMP}out.mp4`]).toString());
  const v = out.streams.find((s: { codec_type: string }) => s.codec_type === 'video');
  const a = out.streams.find((s: { codec_type: string }) => s.codec_type === 'audio');
  assert.equal(v.codec_name, 'h264'); assert.equal(v.width, 1080); assert.equal(v.height, 1920); assert.equal(v.r_frame_rate, '30/1');
  assert.equal(a.codec_name, 'aac'); assert.equal(a.sample_rate, '48000');
  assert.ok(Math.abs(Number(out.format.duration) - tl.duration_s) < 0.15, `durata ${out.format.duration} vs ${tl.duration_s}`);
  assert.ok(statSync(`${TMP}out.mp4`).size < MAX_UPLOAD_BYTES);
  ff('-ss', '4', '-i', `${TMP}out.mp4`, '-frames:v', '1', `${TMP}frame.png`);   // cadrul 2 (fost 720x1280, fără sunet)
});

test('sunetul (M2d): -14 LUFS, vârf sub -1 dBTP, niciun cadru sub -30 LUFS; pat, efect, muzică, card final', async () => {
  const D = `${TMP}sound/`;
  rmSync(D, { recursive: true, force: true }); mkdirSync(D, { recursive: true });
  // cadrul 1 tare, cadrul 2 aproape liniște (ca tunelul din a880b631), cadrul 3 mediu
  ff('-f', 'lavfi', '-i', 'testsrc2=s=1080x1920:r=30:d=3', '-f', 'lavfi', '-i', 'sine=f=300:d=3,volume=-12dB', '-shortest', `${D}s1.mp4`);
  ff('-f', 'lavfi', '-i', 'testsrc2=s=1080x1920:r=30:d=3', '-f', 'lavfi', '-i', 'anoisesrc=d=3:a=0.003', '-shortest', `${D}s2.mp4`);
  ff('-f', 'lavfi', '-i', 'testsrc2=s=1080x1920:r=30:d=3', '-f', 'lavfi', '-i', 'sine=f=500:d=3,volume=-20dB', '-shortest', `${D}s3.mp4`);
  ff('-f', 'lavfi', '-i', 'anoisesrc=d=1:c=brown:a=0.2', `${D}sfx.mp3`);
  ff('-f', 'lavfi', '-i', 'sine=f=110:d=10', `${D}music.mp3`);
  ff('-f', 'lavfi', '-i', 'color=c=0x203040:s=1080x1920:r=30:d=1.2', `${D}card.mp4`);
  const media = [];
  for (const i of [1, 2, 3]) {
    const p = await probe(`${D}s${i}.mp4`);
    media.push({ shot_index: i, src: `s${i}.mp4`, duration_s: p.duration_s, has_audio: p.has_audio });
  }
  const analysis = Object.fromEntries(await Promise.all([1, 2, 3].map(async (i) => [i, { audio: await analyzeShotAudio(`${D}s${i}.mp4`, 0.3, 2.5) }])));
  const tl = buildTimeline({ shots: [{ index: 1, duration_s: 2.5 }, { index: 2, duration_s: 2.5 }, { index: 3, duration_s: 2.5, cut_in: { type: 'smash' } }] },
    media, 'm.mp3', 10, { analysis, sfx: { 2: { src: 'sfx.mp3', lufs: -20 } }, endCard: { src: 'card.mp4', text: 'Ia-ți bilet' } });
  const local: Record<string, string> = { 's1.mp4': `${D}s1.mp4`, 's2.mp4': `${D}s2.mp4`, 's3.mp4': `${D}s3.mp4`,
    'sfx.mp3': `${D}sfx.mp3`, 'm.mp3': `${D}music.mp3`, 'card.mp4': `${D}card.mp4` };
  const rep = await render(tl, local, `${D}out.mp4`, D);
  assert.equal(rep.normalization, 'linear');                             // limitatorul ține loudnorm pe câștig constant

  const total = await measure(`${D}out.mp4`);
  assert.ok(Math.abs(total.integrated_lufs - SOUND.targetLufs) <= 1, `integrat ${total.integrated_lufs}`);
  assert.ok(total.true_peak_dbtp <= SOUND.truePeakDb, `vârf ${total.true_peak_dbtp}`);
  for (const s of await measureSegments(`${D}out.mp4`, track(tl, 'video').filter((v) => !v.card)))
    assert.ok(s.lufs > -30, `cadrul de la ${s.start_s} s: ${s.lufs} LUFS`);
  assert.ok(Math.abs((await probe(`${D}out.mp4`)).duration_s - tl.duration_s) < 0.15);
});

test('loudnorm: limitator doar când câștigul spre țintă ar urca vârful peste limită', () => {
  const m = { input_i: '-24', input_tp: '-3', input_lra: '5', input_thresh: '-34', target_offset: '0' };
  const f = loudnormFilter(m);                                           // +10 dB ar duce vârful la +7: limitat înainte la ținta de vârf minus 10
  const lim = SOUND.truePeakDb - SOUND.tpMarginDb - 10;                  // -12 dB la -1,5 dBTP cu marja de 0,5
  assert.match(f, new RegExp(`^aresample=192000,alimiter=limit=${(10 ** (lim / 20)).toFixed(4).replace('.', '\\.')}:`));
  assert.match(f, new RegExp(`measured_TP=${lim.toFixed(2)}:`));
  assert.ok(!loudnormFilter({ ...m, input_tp: '-20' }).includes('alimiter'));   // vârful rămâne sub limită: fără limitator
});
