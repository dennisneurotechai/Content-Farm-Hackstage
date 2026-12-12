// Proba cap-coadă a montajului pe proiectul Supabase real (rulată de om, din worker/: npm run smoke:montage).
// Creează un script marcat [TEST] cu două cadre sintetice și o muzică în media/_test/<id>/,
// pune jobul montage.render, așteaptă workerul de pe lab, verifică MP4-ul public
// și ȘTERGE tot ce a creat (job, clip, assets, script, fișiere), indiferent de rezultat.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { loadConfig } from '../src/config.js';
import { supabaseClient } from '../src/queue.js';
import { MEDIA_BUCKET } from '../src/constants.js';

const cfg = loadConfig();
const db = supabaseClient(cfg.supabaseUrl, cfg.serviceRoleKey);
const dir = `${cfg.tmpDir}smoke/`;
const TIMEOUT_MS = 120_000;                                            // cât așteptăm workerul
const ff = (...a: string[]) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...a]);
const must = <T>(r: { data: T | null; error: { message: string } | null }, what: string): T => {
  if (r.error || r.data === null) throw new Error(`${what}: ${r.error?.message ?? 'fără date'}`);
  return r.data;
};
type JobRow = { status: string; output: Record<string, unknown> | null; error: string | null };

rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
ff('-f', 'lavfi', '-i', 'testsrc2=s=1280x720:r=25:d=3', '-f', 'lavfi', '-i', 'sine=d=3', '-shortest', `${dir}1.mp4`);
ff('-f', 'lavfi', '-i', 'testsrc=s=720x1280:r=30:d=3', `${dir}2.mp4`);
ff('-f', 'lavfi', '-i', 'sine=f=220:d=10', `${dir}m.mp3`);

const script = must<{ id: string }>(await db.from('scripts').insert({ status: '[TEST] smoke montaj', storyboard: {
  title: '[TEST] proba montajului', shots: [{ index: 1, duration_s: 3, dialogue: [{ line: 'Proba.' }] }, { index: 2, duration_s: 3 }] } })
  .select('id').single(), 'script');
const sid = script.id as string;
const files: string[] = [];
let jobId: string | undefined, clipId: string | undefined;
try {
  for (const [name, kind, shot] of [['1.mp4', 'video', 1], ['2.mp4', 'video', 2], ['m.mp3', 'music', null]] as const) {
    const path = `_test/${sid}/${name}`;
    must(await db.storage.from(MEDIA_BUCKET).upload(path, readFileSync(dir + name), { upsert: true, contentType: kind === 'music' ? 'audio/mpeg' : 'video/mp4' }), `upload ${name}`);
    files.push(path);
    const a = await db.from('assets').insert({ script_id: sid, shot_index: shot, kind, url: path });
    if (a.error) throw new Error(`asset ${name}: ${a.error.message}`);
  }
  const job = must<{ id: string }>(await db.from('jobs').insert({ type: 'montage.render', input: { script_id: sid, variant: 'A' }, script_id: sid, provider: 'ffmpeg' })
    .select('id').single(), 'job');
  jobId = job.id as string;
  const t0 = Date.now();
  let row: JobRow | undefined;
  while (Date.now() - t0 < TIMEOUT_MS) {
    row = must<JobRow>(await db.from('jobs').select('status, output, error').eq('id', jobId).single(), 'poll');
    if (row.status === 'done' || row.status === 'failed') break;
    await new Promise((r) => setTimeout(r, 1000));
  }
  console.log(`job: ${row?.status} în ${((Date.now() - t0) / 1000).toFixed(1)} s`, row?.error ?? '', JSON.stringify(row?.output));
  if (row?.status !== 'done') throw new Error('jobul nu a ajuns done');
  clipId = row.output!.clip_id as string;
  const url = `${cfg.supabaseUrl}/storage/v1/object/public/${MEDIA_BUCKET}/${row.output!.video_url}`;
  const p = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,width,height:format=duration', '-of', 'json', url]).toString());
  const v = p.streams.find((s: { codec_type: string }) => s.codec_type === 'video');
  console.log(`public: ${v.width}x${v.height}, ${Number(p.format.duration).toFixed(2)} s, audio: ${p.streams.some((s: { codec_type: string }) => s.codec_type === 'audio')}`);
  if (v.width !== 1080 || v.height !== 1920) throw new Error('format greșit');
  console.log('SMOKE OK');
} finally {
  // curățenie: tot ce a creat proba
  if (clipId) { files.push(`clips/${clipId}/A.mp4`); await db.from('clips').delete().eq('id', clipId); }
  if (jobId) await db.from('jobs').delete().eq('id', jobId);
  await db.from('assets').delete().eq('script_id', sid);
  await db.from('clips').delete().eq('script_id', sid);
  await db.from('scripts').delete().eq('id', sid);
  await db.storage.from(MEDIA_BUCKET).remove(files);
  rmSync(dir, { recursive: true, force: true });
  console.log('curățat: script, assets, job, clip, fișiere');
}
