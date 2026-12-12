// Testul de modele video prin API-ul ElevenLabs (flows/video, image-to-video), cerut de Dennis pe 12 dec, 22:50.
// Rulat de om din worker/: node --env-file=.env --import tsx scripts/test-modele-video.ts A,F [model1,model2]
// Aceleași cadre și prompturi pe fiecare model (scripts/test-modele-video.json). Costă credite ElevenLabs reale.
// Se reia de unde a rămas: rezultatele sunt în worker/tmp/modele-video/rezultate.json; o pereche gata nu se mai trimite.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { loadConfig } from '../src/config.js';
import { supabaseClient } from '../src/queue.js';
import { MEDIA_BUCKET } from '../src/constants.js';
import { aspectFor, creditsUsed, durationFor, isFreeRejection } from '../src/video-test.js';

const EL = 'https://api.elevenlabs.io/v1';
const conf = JSON.parse(readFileSync(new URL('./test-modele-video.json', import.meta.url), 'utf8'));
const shots = (process.argv[2] ?? 'A,F').split(',');
const models: string[] = process.argv[3] ? process.argv[3].split(',') : conf.models;
const cfg = loadConfig();
if (!cfg.elevenLabsApiKey) throw new Error('lipsește ELEVENLABS_API_KEY în worker/.env');
const H = { 'xi-api-key': cfg.elevenLabsApiKey, 'Content-Type': 'application/json' };
const db = supabaseClient(cfg.supabaseUrl, cfg.serviceRoleKey);
const dir = `${cfg.tmpDir}modele-video/`; mkdirSync(dir, { recursive: true });
const file = `${dir}rezultate.json`;
type Row = { model: string; shot: string; status: string; id?: string; resolution?: string; duration_s?: number; credits?: number | null; error?: string; url?: string; seconds?: number };
const rows: Record<string, Row> = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
const save = () => writeFileSync(file, JSON.stringify(rows, null, 2));

// Contorul de credite al contului (character_count crește cu orice consum)
async function credits(): Promise<number> {
  const r = await fetch(`${EL}/user/subscription`, { headers: H });
  return (await r.json()).character_count as number;
}
// Cadrul de start, inline în base64, ca în pipeline/app.py (img_ref)
const frames: Record<string, object> = {};
async function frame(shot: string) {
  if (!frames[shot]) {
    const buf = Buffer.from(await (await fetch(`${conf.frames_base}${shot}.png`)).arrayBuffer());
    frames[shot] = { type: 'inline_base64', content_base64: buf.toString('base64'), mime_type: 'image/png' };
  }
  return frames[shot];
}

// 1. Trimiterile, una câte una, cu creditele măsurate între ele
for (const model of models) for (const shot of shots) {
  const k = `${model}|${shot}`;
  if (rows[k] && rows[k].status !== 'failed') continue;
  for (const resolution of [conf.resolution, conf.fallback_resolution]) {
    const d = durationFor(model, conf.duration_s);
    const body = { model_id: model, prompt: conf.shots[shot], duration_secs: d, resolution, generate_audio: true, aspect_ratio: aspectFor(model), start_frame: await frame(shot) };
    const before = await credits();
    const r = await fetch(`${EL}/flows/video`, { method: 'POST', headers: H, body: JSON.stringify(body) });
    const res = await r.json().catch(() => ({}));
    if (r.ok && res.id) {
      await new Promise((ok) => setTimeout(ok, 4000));
      rows[k] = { model, shot, status: 'generating', id: res.id, resolution, duration_s: d, credits: creditsUsed(before, await credits()), seconds: Date.now() };
      console.log(`trimis ${k} ${resolution} ${d}s, credite ${rows[k].credits}`);
      break;
    }
    rows[k] = { model, shot, status: 'rejected', resolution, error: `${r.status} ${JSON.stringify(res).slice(0, 300)}` };
    console.log(`refuzat ${k} ${resolution}: ${rows[k].error}`);
    if (!isFreeRejection(r.status)) break;
  }
  save();
}

// 2. Urmărirea până la final, apoi descărcarea și urcarea în media/teste/modele-video/
for (let i = 0; i < 120 && Object.values(rows).some((x) => x.status === 'generating'); i++) {
  for (const x of Object.values(rows).filter((x) => x.status === 'generating')) {
    const res = await (await fetch(`${EL}/flows/video/${x.id}`, { headers: H })).json();
    if (res.status === 'completed') {
      const url = res.content_url ?? res.video?.url;
      const buf = Buffer.from(await (await fetch(url)).arrayBuffer());
      const name = `${x.model}-${x.shot}.mp4`;
      writeFileSync(`${dir}${name}`, buf);
      const up = await db.storage.from(MEDIA_BUCKET).upload(`${conf.storage_prefix}${name}`, buf, { contentType: 'video/mp4', upsert: true });
      x.status = 'completed'; x.seconds = Math.round((Date.now() - (x.seconds ?? Date.now())) / 1000);
      x.url = up.error ? undefined : `${cfg.supabaseUrl}/storage/v1/object/public/${MEDIA_BUCKET}/${conf.storage_prefix}${name}`;
      console.log(`gata ${x.model}|${x.shot} în ${x.seconds}s`);
    } else if (['failed', 'nsfw', 'canceled'].includes(res.status)) {
      x.status = 'failed'; x.error = JSON.stringify(res).slice(0, 300);
      console.log(`eșuat ${x.model}|${x.shot}: ${x.error}`);
    }
    save();
  }
  await new Promise((ok) => setTimeout(ok, 15000));
}
console.log(JSON.stringify(Object.values(rows).map(({ model, shot, status, credits, resolution }) => ({ model, shot, status, credits, resolution }))));
