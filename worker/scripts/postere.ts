// Completează posterele (src/poster.ts) pentru clipurile vechi: pentru fiecare clips.video_url fără `_poster.webp` în media,
// ffmpeg citește doar începutul MP4-ului prin URL-ul public, scoate cadrul și îl urcă. Rulează: npm run postere (din worker/).
// Atinge: citește clips, scrie în storage media. Nu schimbă nimic în tabele.
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { MEDIA_BUCKET, POSTER } from '../src/constants.js';
import { makePoster, posterPath } from '../src/poster.js';
import { bucketPath } from '../src/montage-store.js';

const db = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
const pub = (p: string) => db.storage.from(MEDIA_BUCKET).getPublicUrl(p).data.publicUrl;
const { data, error } = await db.from('clips').select('id, video_url').not('video_url', 'is', null);
if (error) throw error;
const dir = await mkdtemp(join(tmpdir(), 'postere-'));
let facute = 0, existau = 0, sarite = 0;
for (const c of data) {
  const u = c.video_url as string;
  if (/^https?:\/\//.test(u) || !/\.mp4$/i.test(u)) { sarite++; continue; }    // doar fișierele din media
  const src = bucketPath(u), dest = posterPath(src);
  if ((await fetch(pub(dest), { method: 'HEAD' })).ok) { existau++; continue; }
  try {
    const f = join(dir, `${c.id}.webp`); await makePoster(pub(src), f);
    const up = await db.storage.from(MEDIA_BUCKET).upload(dest, await readFile(f), { upsert: true, contentType: POSTER.contentType });
    if (up.error) throw up.error;
    facute++;
  } catch (e) { sarite++; console.error(`${c.id}: ${(e as Error).message.slice(0, 160)}`); }
}
await rm(dir, { recursive: true, force: true });
console.log(`postere: ${facute} făcute, ${existau} existau deja, ${sarite} sărite, din ${data.length} clipuri`);
