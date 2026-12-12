// Testele efectelor sonore (M3c): clientul ElevenLabs (cererea trimisă, costul) cu un fetch fals,
// durata efectului și handlerul sfx.generate (doar ce lipsește, eroare când nu merge nimic).
import { describe, expect, it } from 'vitest';
import { elevenLabsSfx, sfxDuration, type SfxClient } from '../src/sfx.js';
import { sfxGenerate } from '../src/handlers/sfx-generate.js';
import { SFX } from '../src/constants.js';
import type { AssetRow, MontageStore } from '../src/montage-store.js';
import type { Job } from '../src/types.js';

describe('elevenLabsSfx', () => {
  it('trimite textul, durata și modelul, cu cheia în antet; costul din durată', async () => {
    let seen: { url: string; init: RequestInit } | undefined;
    const fakeFetch = (async (url: string, init: RequestInit) => { seen = { url, init }; return new Response(new Uint8Array([1, 2, 3])); }) as unknown as typeof fetch;
    const r = await elevenLabsSfx('cheie-test', fakeFetch).generate('pași pe beton', 3);
    expect(seen!.url).toBe(`${SFX.url}?output_format=${SFX.outputFormat}`);
    expect((seen!.init.headers as Record<string, string>)['xi-api-key']).toBe('cheie-test');
    expect(JSON.parse(seen!.init.body as string)).toEqual({ text: 'pași pe beton', duration_seconds: 3, prompt_influence: SFX.promptInfluence, model_id: SFX.model });
    expect(r).toEqual({ audio: Buffer.from([1, 2, 3]), credits: 120, costUsd: 0.006 });
  });
  it('eroarea HTTP ajunge în mesaj', async () => {
    const fakeFetch = (async () => new Response('quota', { status: 401 })) as unknown as typeof fetch;
    await expect(elevenLabsSfx('x', fakeFetch).generate('a', 1)).rejects.toThrow(/HTTP 401 quota/);
  });
  it('durata: cadrul + margine, între limitele API-ului', () => {
    expect(sfxDuration(3)).toBe(4); expect(sfxDuration()).toBe(SFX.defaultS + SFX.marginS); expect(sfxDuration(40)).toBe(SFX.maxS);
  });
});

describe('sfx.generate', () => {
  const job = (input: Record<string, unknown>): Job => ({ id: 'j1', type: 'sfx.generate', input, status: 'running',
    provider: null, model: null, attempts: 1, max_attempts: 3, script_id: null, clip_id: null, avatar_id: null });
  const store = (assets: AssetRow[], inserted: number[]): MontageStore => ({
    async getStoryboard() { return { shots: [{ index: 1, duration_s: 2, sfx: 'neon', sfx_prompt: 'neon hum' }, { index: 2, duration_s: 2, sfx: 'pași', sfx_prompt: 'steps' }, { index: 3, duration_s: 2, sfx: 'doar în română' }] }; },
    async listAssets() { return assets; },
    async insertAsset(r) { inserted.push(r.shot_index!); },
    async download() {}, async upload() {}, async findOrCreateClip() { return 'c'; }, async updateClip() {},
    async getClip() { throw new Error('nefolosit'); },
  });
  const ok: SfxClient = { async generate(_t, d) { return { audio: Buffer.from('x'), credits: d * 40, costUsd: d * 0.002 }; } };

  it('doar cadrele cu sfx și fără asset; costul în job', async () => {
    const inserted: number[] = [];
    const r = await sfxGenerate(store([{ id: 'a', kind: 'sfx', shot_index: 2, url: 'u', created_at: 'x' }], inserted), ok, 'tmp/sfx-test/')(job({ script_id: 's' }));
    expect(inserted).toEqual([1]); expect(r.costUsd).toBeCloseTo(0.006); expect(r.output.created).toEqual([1]);
    expect(r.output.notes).toEqual(['sfx cadrul 3: lipsește sfx_prompt (engleză), nu generez din română']);
  });
  it('doar cadrul cerut; eroare când nu iese niciun efect', async () => {
    const inserted: number[] = [];
    await sfxGenerate(store([], inserted), ok, 'tmp/sfx-test/')(job({ script_id: 's', shot_index: 2 }));
    expect(inserted).toEqual([2]);
    const again: number[] = [];                                         // force: refăcut, deși are deja efect
    await sfxGenerate(store([{ id: 'a', kind: 'sfx', shot_index: 2, url: 'u', created_at: 'x' }], again), ok, 'tmp/sfx-test/')(job({ script_id: 's', shot_index: 2, force: true }));
    expect(again).toEqual([2]);
    const asked: string[] = [];                                         // promptul explicit bate storyboard-ul; fără shot_index: eroare
    const spy: SfxClient = { async generate(t, d) { asked.push(t); return ok.generate(t, d); } };
    await sfxGenerate(store([], []), spy, 'tmp/sfx-test/')(job({ script_id: 's', shot_index: 3, prompt: 'concrete grit, heavy breathing' }));
    expect(asked).toEqual(['concrete grit, heavy breathing']);
    await expect(sfxGenerate(store([], []), spy, 'tmp/sfx-test/')(job({ script_id: 's', prompt: 'x' }))).rejects.toThrow(/doar cu shot_index/);
    const bad: SfxClient = { async generate() { throw new Error('HTTP 500'); } };
    await expect(sfxGenerate(store([], []), bad, 'tmp/sfx-test/')(job({ script_id: 's' }))).rejects.toThrow(/HTTP 500/);
  });
});
