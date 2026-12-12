// Proba cap-coadă a montajului pe proiectul Supabase real (rulată de om, din worker/: npm run smoke:montage).
// Creează un script marcat [TEST] cu două cadre sintetice și o muzică în media/_test/<id>/,
// pune jobul montage.render pentru varianta A și o variantă B (alt hook, fără muzică), apoi montage.export_xml pe A, așteaptă workerul
// de pe lab, verifică MP4-urile publice și pachetul Premiere, apoi o editare prin text (edits → varianta următoare)
// și ȘTERGE tot ce a creat (job, clip, assets, script, fișiere), indiferent de rezultat.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
const jobIds: string[] = [], clipIds: string[] = [];
try {
  for (const [name, kind, shot] of [['1.mp4', 'video', 1], ['2.mp4', 'video', 2], ['m.mp3', 'music', null]] as const) {
    const path = `_test/${sid}/${name}`;
    must(await db.storage.from(MEDIA_BUCKET).upload(path, readFileSync(dir + name), { upsert: true, contentType: kind === 'music' ? 'audio/mpeg' : 'video/mp4' }), `upload ${name}`);
    files.push(path);
    const a = await db.from('assets').insert({ script_id: sid, shot_index: shot, kind, url: path });
    if (a.error) throw new Error(`asset ${name}: ${a.error.message}`);
  }
  const variants = [
    { variant: 'A' },
    { variant: 'B', overrides: { shot_order: [2, 1], hook_text: 'Varianta B: alt hook', music: null } },
  ];
  /** Pune un job, așteaptă workerul de pe lab, întoarce ieșirea (aruncă dacă nu ajunge done). */
  const runJob = async (type: string, input: Record<string, unknown>, label: string): Promise<Record<string, unknown>> => {
    const job = must<{ id: string }>(await db.from('jobs').insert({ type, input, script_id: sid, provider: 'ffmpeg' }).select('id').single(), 'job');
    jobIds.push(job.id);
    const t0 = Date.now();
    let row: JobRow | undefined;
    while (Date.now() - t0 < TIMEOUT_MS) {
      row = must<JobRow>(await db.from('jobs').select('status, output, error').eq('id', job.id).single(), 'poll');
      if (row.status === 'done' || row.status === 'failed') break;
      await new Promise((r) => setTimeout(r, 1000));
    }
    console.log(`${label}: ${row?.status} în ${((Date.now() - t0) / 1000).toFixed(1)} s`, row?.error ?? '', JSON.stringify(row?.output));
    if (row?.status !== 'done') throw new Error(`${label} nu a ajuns done`);
    return row.output!;
  };
  for (const v of variants) {
    const out = await runJob('montage.render', { script_id: sid, ...v }, v.variant);
    const row = { output: out };
    const clipId = row.output!.clip_id as string;
    clipIds.push(clipId); files.push(row.output!.video_url as string);
    const url = `${cfg.supabaseUrl}/storage/v1/object/public/${MEDIA_BUCKET}/${row.output!.video_url}`;
    const p = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,width,height:format=duration', '-of', 'json', url]).toString());
    const vs = p.streams.find((s: { codec_type: string }) => s.codec_type === 'video');
    console.log(`   public: ${vs.width}x${vs.height}, ${Number(p.format.duration).toFixed(2)} s`);
    if (vs.width !== 1080 || vs.height !== 1920) throw new Error('format greșit');
  }
  if (new Set(clipIds).size !== variants.length) throw new Error('variantele trebuiau să fie clipuri separate');

  // exportul Premiere al variantei A: ZIP public cu proiect.xml și media/
  const exp = await runJob('montage.export_xml', { clip_id: clipIds[0] }, 'export Premiere A');
  files.push(exp.zip_url as string);
  const zipFile = `${dir}premiere.zip`;
  const zr = await fetch(`${cfg.supabaseUrl}/storage/v1/object/public/${MEDIA_BUCKET}/${exp.zip_url}`);
  if (!zr.ok) throw new Error(`ZIP public: HTTP ${zr.status}`);
  writeFileSync(zipFile, Buffer.from(await zr.arrayBuffer()));
  const list = execFileSync('unzip', ['-Z1', zipFile]).toString();
  if (!list.includes('premiere/proiect.xml') || !list.includes('premiere/media/eticheta-ai-1.png')) throw new Error('pachet Premiere incomplet');
  console.log(`   ZIP public: ${list.trim().split('\n').length} intrări, ${(Number(exp.size_bytes) / 1048576).toFixed(1)} MB`);

  // editarea prin text pe A (D1b): trigger-ul pune edit.apply, workerul scoate varianta următoare
  const edit = must<{ id: string }>(await db.from('edits').insert({ clip_id: clipIds[0], prompt: 'fără muzică, alt hook' }).select('id').single(), 'edit');
  const te = Date.now();
  let er: { status: string; result_clip_id: string | null; note: string | null; error: string | null } | undefined;
  while (Date.now() - te < TIMEOUT_MS) {
    er = must(await db.from('edits').select('status, result_clip_id, note, error').eq('id', edit.id).single(), 'edit poll');
    if (['done', 'failed', 'needs_generation'].includes(er!.status)) break;
    await new Promise((r) => setTimeout(r, 1000));
  }
  console.log(`editare: ${er?.status} în ${((Date.now() - te) / 1000).toFixed(1)} s`, er?.note ?? '', er?.error ?? '');
  const ej = must<{ id: string }[]>(await db.from('jobs').select('id').eq('type', 'edit.apply').eq('input->>edit_id', edit.id), 'edit job');
  jobIds.push(...ej.map((x) => x.id));
  if (er?.status !== 'done' || !er.result_clip_id) throw new Error('editarea nu a ajuns done');
  const ec = must<{ variant: string; video_url: string }>(await db.from('clips').select('variant, video_url').eq('id', er.result_clip_id).single(), 'edit clip');
  files.push(ec.video_url);
  console.log(`   varianta nouă ${ec.variant}: ${ec.video_url}`);
  console.log('SMOKE OK');
} finally {
  // curățenie: tot ce a creat proba
  if (jobIds.length) await db.from('jobs').delete().in('id', jobIds);
  await db.from('edits').delete().in('clip_id', clipIds);
  await db.from('assets').delete().eq('script_id', sid);
  await db.from('clips').delete().eq('script_id', sid);
  await db.from('scripts').delete().eq('id', sid);
  await db.storage.from(MEDIA_BUCKET).remove(files);
  rmSync(dir, { recursive: true, force: true });
  console.log('curățat: script, assets, job, clip, fișiere');
}
