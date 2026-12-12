// Efectele sonore ale cadrelor (M3c): din shot.sfx_prompt (în engleză; modelul nu înțelege româna: testat pe 12 dec,
// descrierea în română a dat doar zgomot uniform) face efectul cu ElevenLabs Sound Effects,
// îl urcă în media/scripts/<script_id>/sfx/shot-<n>-<timp>.mp3 și îl scrie în assets (kind 'sfx', shot_index).
// Idempotent: un cadru care are deja asset sfx nu se mai generează (variantele și editările nu cumpără din nou);
// force = se refac oricum (un efect prost), montajul ia apoi cel mai nou asset al cadrului.
// Folosit de handlerul sfx.generate și, înainte de montaj, de montage.render (dacă există cheia ELEVENLABS_API_KEY).
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { SFX } from './constants.js';
import type { AssetRow, MontageStore } from './montage-store.js';
import type { Storyboard } from '../../montage/src/timeline.ts';

/** Un efect generat: sunetul și cât a costat. */
export interface SfxResult { audio: Buffer; credits: number; costUsd: number }
export interface SfxClient { generate(text: string, durationS: number): Promise<SfxResult> }

/** Clientul ElevenLabs; costul din durată (API-ul nu întoarce costul în răspuns). */
export function elevenLabsSfx(apiKey: string, fetchFn: typeof fetch = fetch): SfxClient {
  return {
    async generate(text, durationS) {
      const r = await fetchFn(`${SFX.url}?output_format=${SFX.outputFormat}`, {
        method: 'POST',
        headers: { 'xi-api-key': apiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, duration_seconds: durationS, prompt_influence: SFX.promptInfluence, model_id: SFX.model }),
      });
      if (!r.ok) throw new Error(`ElevenLabs sfx: HTTP ${r.status} ${(await r.text()).slice(0, 200)}`);
      return { audio: Buffer.from(await r.arrayBuffer()), credits: durationS * SFX.creditsPerSecond, costUsd: Math.round(durationS * SFX.usdPerSecond * 10000) / 10000 };
    },
  };
}

/** Durata efectului pentru un cadru: durata din storyboard + margine, între limitele API-ului. */
export const sfxDuration = (shotS?: number) => Math.min(SFX.maxS, Math.max(SFX.minS, (shotS ?? SFX.defaultS) + SFX.marginS));

/**
 * Generează efectele care lipsesc pentru cadrele scriptului (doar shots, dacă e dat; prompts: promptul dat explicit, pe cadru).
 * Întoarce câte s-au făcut și costul total; un efect care cade se notează, restul merg mai departe.
 */
export async function ensureSfx(store: MontageStore, client: SfxClient, scriptId: string, sb: Storyboard, assets: AssetRow[],
  tmpDir: string, shots?: number[], force = false, prompts: Record<number, string> = {}): Promise<{ created: number[]; costUsd: number; notes: string[] }> {
  const have = force ? new Set<number>() : new Set(assets.filter((a) => a.kind === 'sfx' && a.shot_index !== null).map((a) => a.shot_index!));
  const out = { created: [] as number[], costUsd: 0, notes: [] as string[] };
  for (const shot of sb.shots) {
    if (have.has(shot.index) || (shots && !shots.includes(shot.index))) continue;
    // promptul dat explicit (sfx.generate) sau cel în engleză din storyboard; doar shot.sfx (română) = nu se cumpără
    const text = (prompts[shot.index] ?? shot.sfx_prompt)?.trim();
    if (!text) { if (shot.sfx?.trim()) out.notes.push(`sfx cadrul ${shot.index}: lipsește sfx_prompt (engleză), nu generez din română`); continue; }
    try {
      const dur = sfxDuration(shot.duration_s);
      const res = await client.generate(text, dur);
      const file = join(tmpDir, `sfx-${shot.index}.mp3`);
      await writeFile(file, res.audio);
      const path = `scripts/${scriptId}/${SFX.pathPrefix}/shot-${shot.index}-${Date.now()}.mp3`;   // nume nou la fiecare generare (force nu suprascrie)
      await store.upload(path, file, 'audio/mpeg');
      await store.insertAsset({ script_id: scriptId, shot_index: shot.index, kind: 'sfx', url: path,
        meta: { prompt: text, description: shot.sfx ?? null, duration_s: dur, model: SFX.model, credits: res.credits, cost_usd: res.costUsd } });
      out.created.push(shot.index); out.costUsd += res.costUsd;
    } catch (e) {
      out.notes.push(`sfx cadrul ${shot.index}: ${(e as Error).message.slice(0, 200)}`);
    }
  }
  out.costUsd = Math.round(out.costUsd * 10000) / 10000;
  return out;
}
