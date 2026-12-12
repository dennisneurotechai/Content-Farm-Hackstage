// Handlerul jobului montage.export_xml (D2), contractul din docs/02-plan.md:
// input { clip_id } → citește clips.timeline, descarcă cadrele și muzica, face pachetul Premiere
// (montage/src/premiere.ts: XML Final Cut Pro 7 + texte + subtitrări; video-urile ca linkuri publice cu scripturi de descărcare,
// sau în arhivă cu input.embed = true) și îl urcă în
// media/clips/<clip_id>/<variant>-premiere.zip. Pus de web/ la butonul „Export Premiere”. Cost zero (lab).
import { mkdir, rm, stat } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { exportPremiere } from '../../../montage/src/premiere.ts';
import { MAX_UPLOAD_BYTES } from '../../../montage/src/constants.ts';
import type { MontageStore } from '../montage-store.js';
import type { Handler } from '../types.js';

/** Calea pachetului în bucket: aceeași pentru același clip (un export nou o suprascrie). */
export const premiereZipPath = (clipId: string, variant: string) => `clips/${clipId}/${variant}-premiere.zip`;

export function montageExportXml(store: MontageStore, tmpRoot: string): Handler {
  return async (job) => {
    const clipId = (job.input.clip_id as string | undefined) ?? job.clip_id;
    if (!clipId) throw new Error('montage.export_xml: lipsește clip_id');
    const clip = await store.getClip(clipId);
    if (!clip.timeline) throw new Error(`clipul ${clipId} nu are timeline: rulează întâi montage.render`);
    const tl = clip.timeline;
    const dir = join(tmpRoot, job.id);
    await mkdir(dir, { recursive: true });
    try {
      // fiecare fișier din timeline (cadre, cardul final, efecte, muzică), descărcat o singură dată
      const local: Record<string, string> = {};
      const srcs = tl.tracks.filter((t) => t.kind === 'video' || t.kind === 'music' || t.kind === 'sfx').flatMap((t) => t.items.map((i) => i.src!)).filter(Boolean);
      for (const [n, src] of [...new Set(srcs)].entries()) {
        const file = join(dir, `src-${n}${extname(src.split('?')[0]) || '.mp4'}`);
        await store.download(src, file);
        local[src] = file;
      }
      // implicit: video-urile rămân la linkurile lor publice (arhiva are doar XML, texte și scripturile de descărcare);
      // input.embed = true le pune în arhivă (merge doar sub 50 MB)
      const links = job.input.embed === true || !store.publicUrl ? undefined : Object.fromEntries(Object.keys(local).map((s) => [s, store.publicUrl!(s)]));
      const zip = await exportPremiere(tl, local, dir, `Content Farm ${clip.variant} ${clipId.slice(0, 8)}`, 'premiere', links);
      const size = (await stat(zip)).size;
      if (size > MAX_UPLOAD_BYTES) throw new Error(`pachetul are ${(size / 1048576).toFixed(1)} MB, peste limita de 50 MB`);
      const path = premiereZipPath(clipId, clip.variant);
      await store.upload(path, zip, 'application/zip');
      return { output: { clip_id: clipId, variant: clip.variant, zip_url: path, size_bytes: size, media: links ? 'linkuri' : 'în arhivă' }, costUsd: 0 };
    } finally {
      await rm(dir, { recursive: true, force: true });                   // nimic nu rămâne pe disc
    }
  };
}
