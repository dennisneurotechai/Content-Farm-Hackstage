// Handlerul jobului sfx.generate (M3c): input { script_id, shot_index?, force?, prompt? } (prompt: în engleză, doar cu shot_index) → efectele sonore lipsă ale scriptului
// (sau doar ale cadrului dat; force: true = refăcute chiar dacă există), cu ElevenLabs, în assets kind 'sfx'. Costul real intră în jobs.cost_usd.
// Cine îl cere: pipeline/ după storyboard (vezi docs/DECISIONS.md); montage.render face oricum ce lipsește.
import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { ensureSfx, type SfxClient } from '../sfx.js';
import type { MontageStore } from '../montage-store.js';
import type { Handler } from '../types.js';

export function sfxGenerate(store: MontageStore, client: SfxClient, tmpRoot: string): Handler {
  return async (job) => {
    const scriptId = (job.input.script_id as string | undefined) ?? job.script_id;
    if (!scriptId) throw new Error('sfx.generate: lipsește script_id');
    const shot = job.input.shot_index as number | undefined;
    const prompt = job.input.prompt as string | undefined;
    if (prompt !== undefined && shot === undefined) throw new Error('sfx.generate: prompt merge doar cu shot_index');
    const dir = join(tmpRoot, job.id);
    await mkdir(dir, { recursive: true });
    try {
      const [sb, assets] = await Promise.all([store.getStoryboard(scriptId), store.listAssets(scriptId)]);
      const r = await ensureSfx(store, client, scriptId, sb, assets, dir, shot === undefined ? undefined : [shot], job.input.force === true,
        prompt !== undefined && shot !== undefined ? { [shot]: prompt } : {});
      if (r.notes.length && !r.created.length) throw new Error(r.notes.join('; '));   // n-a mers nimic: reîncercare
      return { output: { script_id: scriptId, created: r.created, notes: r.notes }, costUsd: r.costUsd };
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  };
}
