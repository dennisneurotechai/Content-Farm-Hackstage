// Măsoară sunetul unui clip din clips (M2d): loudness integrat, vârful real și loudness-ul pe cadru, din timeline.
// Rulat de om din worker/: npm run -s measure -- <clip_id>. Descarcă printr-un URL semnat nou, cu parametru unic,
// ca o randare refăcută peste același fișier să nu fie citită din cache.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { loadConfig } from '../src/config.js';
import { supabaseClient } from '../src/queue.js';
import { MEDIA_BUCKET } from '../src/constants.js';
import { measure, measureSegments } from '../../montage/src/loudness.ts';
import type { Timeline } from '../../montage/src/timeline.ts';

const clipId = process.argv[2];
if (!clipId) throw new Error('folosire: npm run -s measure -- <clip_id>');
const cfg = loadConfig();
const db = supabaseClient(cfg.supabaseUrl, cfg.serviceRoleKey);
const { data, error } = await db.from('clips').select('video_url, timeline').eq('id', clipId).single();
if (error) throw new Error(error.message);
const signed = await db.storage.from(MEDIA_BUCKET).createSignedUrl(data.video_url as string, 60);
if (signed.error) throw new Error(signed.error.message);
const res = await fetch(`${signed.data.signedUrl}&t=${Date.now()}`, { cache: 'no-store' });
if (!res.ok) throw new Error(`descărcare: HTTP ${res.status}`);
const dir = `${cfg.tmpDir}measure-${clipId}/`; mkdirSync(dir, { recursive: true });
const file = `${dir}clip.mp4`;
writeFileSync(file, Buffer.from(await res.arrayBuffer()));
const tl = data.timeline as Timeline;
const total = await measure(file);
console.log(`integrat: ${total.integrated_lufs} LUFS, vârf: ${total.true_peak_dbtp} dBTP`);
for (const s of await measureSegments(file, tl.tracks[0].items.map((v) => ({ start_s: v.start_s, duration_s: v.duration_s }))))
  console.log(`  ${s.start_s.toFixed(2)}–${(s.start_s + s.duration_s).toFixed(2)} s: ${s.lufs} LUFS`);
rmSync(dir, { recursive: true, force: true });
