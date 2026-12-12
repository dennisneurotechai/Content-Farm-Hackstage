// Proba publicării pe TikTok, PRIVATĂ (SELF_ONLY), rulată de om din worker/: npm run probe:tiktok
// Montează un clip de test (montage/, cu eticheta AI), îl urcă în media/_test/<id>/, creează scriptul și clipul [TEST]
// deja aprobate (INSERT, deci trigger-ul nu pune și Instagram), pune un singur job publish.post pe TikTok
// cu tiktok_privacy = SELF_ONLY și așteaptă rezultatul. Nu șterge nimic: postarea există pe TikTok (privată).
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { loadConfig } from '../src/config.js';
import { supabaseClient } from '../src/queue.js';
import { MEDIA_BUCKET } from '../src/constants.js';
import { buildTimeline } from '../../montage/src/timeline.ts';
import { probe } from '../../montage/src/probe.ts';
import { render } from '../../montage/src/render.ts';

const cfg = loadConfig();
const db = supabaseClient(cfg.supabaseUrl, cfg.serviceRoleKey);
const dir = `${cfg.tmpDir}probe-tiktok/`;
const TIMEOUT_MS = 240_000;
const ff = (...a: string[]) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...a]);

rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
ff('-f', 'lavfi', '-i', 'gradients=s=1080x1920:d=4:speed=0.02:c0=0x070B1E:c1=0x2E44CE', '-f', 'lavfi', '-i', 'sine=f=330:d=4', '-shortest', `${dir}1.mp4`);
ff('-f', 'lavfi', '-i', 'gradients=s=1080x1920:d=4:speed=0.02:c0=0x2E44CE:c1=0x5A9CEE', '-f', 'lavfi', '-i', 'sine=f=440:d=4', '-shortest', `${dir}2.mp4`);
const sb = { title: '[TEST] Proba publicării Content Farm', shots: [
  { index: 1, duration_s: 4, on_screen_text: 'Proba Content Farm', dialogue: [{ line: 'Clip de test, publicat automat.' }] },
  { index: 2, duration_s: 4, dialogue: [{ line: 'Privat, doar pentru echipă.' }] }] };
const media = [];
for (const i of [1, 2]) media.push({ shot_index: i, src: `shot-${i}`, duration_s: (await probe(`${dir}${i}.mp4`)).duration_s, has_audio: true });
const tl = buildTimeline(sb, media);
await render(tl, { 'shot-1': `${dir}1.mp4`, 'shot-2': `${dir}2.mp4` }, `${dir}out.mp4`, dir);

const script = await db.from('scripts').insert({ status: '[TEST] probă publicare', storyboard: sb }).select('id').single();
if (script.error) throw new Error(script.error.message);
const sid = script.data.id as string;
const path = `_test/${sid}/A.mp4`;
const up = await db.storage.from(MEDIA_BUCKET).upload(path, readFileSync(`${dir}out.mp4`), { upsert: true, contentType: 'video/mp4' });
if (up.error) throw new Error(up.error.message);
const clip = await db.from('clips').insert({ script_id: sid, variant: 'A', video_url: path, timeline: tl, status: 'approved', ai_label: true, approved_by: '[TEST] probă' })
  .select('id').single();
if (clip.error) throw new Error(clip.error.message);
const job = await db.from('jobs').insert({ type: 'publish.post', provider: 'blotato', script_id: sid, clip_id: clip.data.id,
  input: { clip_id: clip.data.id, platform: 'tiktok', tiktok_privacy: 'SELF_ONLY', caption: '[TEST] Proba publicării automate Content Farm.' } })
  .select('id').single();
if (job.error) throw new Error(job.error.message);
console.log(`script ${sid}, clip ${clip.data.id}, job ${job.data.id}`);
const t0 = Date.now();
for (;;) {
  const r = await db.from('jobs').select('status, output, error, attempts').eq('id', job.data.id).single();
  if (r.data && (r.data.status === 'done' || r.data.status === 'failed' || (r.data.status === 'queued' && r.data.error))) {
    console.log(`job: ${r.data.status} (încercarea ${r.data.attempts}) în ${((Date.now() - t0) / 1000).toFixed(0)} s`, r.data.error ?? '', JSON.stringify(r.data.output));
    break;
  }
  if (Date.now() - t0 > TIMEOUT_MS) { console.log('timp depășit; vezi jobs și posts'); break; }
  await new Promise((res) => setTimeout(res, 2000));
}
const post = await db.from('posts').select('status, url, external_id, error, tracked_link').eq('clip_id', clip.data.id);
console.log('posts:', JSON.stringify(post.data));
rmSync(dir, { recursive: true, force: true });
