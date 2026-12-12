// Test real de randare: trei cadre sintetice neuniforme (16:9 la 25 fps cu sunet, 9:16 mic fără sunet,
// 1080x1920 la 60 fps mai lung decât cere storyboard-ul) plus o muzică mai scurtă decât clipul.
// Verifică ieșirea cu ffprobe și salvează un cadru PNG pentru verificarea vizuală a etichetei.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildTimeline } from '../src/timeline.ts';
import { probe } from '../src/probe.ts';
import { render } from '../src/render.ts';
import { MAX_UPLOAD_BYTES } from '../src/constants.ts';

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
