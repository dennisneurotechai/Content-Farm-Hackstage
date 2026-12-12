// Test cap-coadă pentru clip.extract (K1): un „episod” 16:9 generat cu FFmpeg, transcrierea și Claude simulate,
// tăierea și cadrajul reale. Verifică: momentele potrivite pe cuvinte, fișierul 1080x1920 urcat, scriptul cu storyboard-ul
// source_footage, cele 3 joburi montage.render (headline block, signature word, clean karaoke, fiecare cu hook-ul ei, CC4),
// trecerea pe Headline la QA-ul de fețe picat (CC3), refuzul fără drepturi și folderul temporar șters.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { clipExtract } from '../src/handlers/clip-extract.js';
import { probe } from '../../montage/src/probe.ts';
import type { ClipStore } from '../src/clip-store.js';
import type { MontageStore } from '../src/montage-store.js';
import type { Job } from '../src/types.js';

const ROOT = fileURLToPath(new URL('../tmp/test-clip/', import.meta.url));
const FIX = `${ROOT}fixtures/`, OUT = `${ROOT}uploaded/`, WORK = `${ROOT}work/`;
const ff = (...a: string[]) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...a]);

const words = Array.from({ length: 140 }, (_, i) => ({ w: `cuvânt${i}`, s: i * 0.5, e: i * 0.5 + 0.4 }));   // 70 s de vorbire
const segments = Array.from({ length: 14 }, (_, k) => ({ text: words.slice(k * 10, k * 10 + 10).map((w) => w.w).join(' '),
  s: words[k * 10].s, e: words[k * 10 + 9].e, words: words.slice(k * 10, k * 10 + 10) }));

function fakes() {
  const calls = { scripts: [] as Record<string, unknown>[], assets: [] as { script_id: string; url: string; kind: string }[], jobs: [] as { type: string; input: Record<string, unknown> }[], uploads: [] as string[], prompt: '' };
  const clips: ClipStore = {
    async createScript(sb) { calls.scripts.push(sb); return `s${calls.scripts.length}`; },
    async insertAsset(r) { calls.assets.push(r); },
    async enqueue(type, _s, input) { calls.jobs.push({ type, input }); return `j${calls.jobs.length}`; },
  };
  const montage = {
    async download(src: string, dest: string) { copyFileSync(FIX + src.split('/').pop(), dest); },
    async upload(path: string, file: string) { mkdirSync(OUT, { recursive: true }); copyFileSync(file, OUT + path.replaceAll('/', '_')); calls.uploads.push(path); },
  } as unknown as MontageStore;
  return { calls, clips, montage };
}
const job = (input: Record<string, unknown>): Job => ({ id: 'job-k1', type: 'clip.extract', input, status: 'running',
  provider: null, model: null, attempts: 1, max_attempts: 3, script_id: null, clip_id: null, avatar_id: null });

beforeAll(() => {
  rmSync(ROOT, { recursive: true, force: true }); mkdirSync(FIX, { recursive: true });
  ff('-f', 'lavfi', '-i', 'testsrc2=s=1280x720:r=25:d=72', '-f', 'lavfi', '-i', 'sine=d=72', '-shortest', '-c:v', 'libx264', '-preset', 'ultrafast', `${FIX}episod.mp4`);
});

describe('clip.extract', () => {
  it('fără drepturi declarate: refuză înainte de orice descărcare', async () => {
    const f = fakes();
    const h = clipExtract({ ...f, pick: async () => ({ moments: [], cost_usd: 0 }), tmpDir: WORK });
    await expect(h(job({ file: 'uploads/episod.mp4' }))).rejects.toThrow(/rights/);
    expect(f.calls.uploads).toEqual([]);
  });

  it('episodul → momente 9:16 urcate, scripturi source_footage, 3 variante pe moment', async () => {
    const f = fakes();
    const h = clipExtract({ ...f, tmpDir: WORK, log: () => {}, faceCheck: async () => 0,
      transcribe: async () => ({ text: '', segments, device: 'test' }),
      pick: async (t) => { f.calls.prompt = t; return { cost_usd: 0.05, moments: [
        { start_s: 2.2, end_s: 20, title: 'Primul', hook: 'Uite ce zice', hooks: ['Uite ce zice', 'Ai crede asta?', ' '], caption: 'Text 1', why: 'amuzant' },
        { start_s: 10, end_s: 30, title: 'Suprapus', hook: 'x', caption: 'x', why: 'x' },
        { start_s: 40.1, end_s: 58, title: 'Al doilea', hook: 'Final', caption: 'Text 2', why: 'citat' },
      ] }; } });
    const r = await h(job({ file: 'uploads/episod.mp4', rights: 'Global Records (materialele organizatorilor)', cta: { text: 'Bilete' }, preset: 'vertical' }));
    expect(f.calls.prompt).toMatch(/^\[0\.0\] cuvânt0 /);
    const moments = r.output.moments as { title: string; start_s: number; end_s: number }[];
    expect(moments.map((m) => m.title)).toEqual(['Primul', 'Al doilea']);                 // cel suprapus a ieșit
    expect(moments[0].start_s).toBe(1.85);                                                // pe cuvântul de la 2 s
    expect(r.costUsd).toBe(0.1);                                          // 2 momente din 5 cerute: încă o cerere (aceeași simulare)
    const sb = f.calls.scripts[0] as { source_footage: boolean; title: string; caption: string; source: { rights: string; start_s: number }; shots: { on_screen_text: string; duration_s: number }[]; cta: unknown };
    expect(sb.source_footage).toBe(true); expect(sb.caption).toBe('Text 1'); expect(sb.cta).toEqual({ text: 'Bilete' });
    expect(sb.source.rights).toMatch(/Global Records/); expect(sb.shots[0].on_screen_text).toBe('Uite ce zice');
    expect(f.calls.jobs.map((j) => (j.input.overrides as { subtitle_style: string }).subtitle_style)).toEqual(['block', 'word', 'karaoke', 'block', 'word', 'karaoke']);
    expect(f.calls.jobs.every((j) => j.type === 'montage.render')).toBe(true);
    expect(f.calls.jobs.slice(0, 3).map((j) => [j.input.variant, (j.input.overrides as { hook_text?: string }).hook_text]))
      .toEqual([['headline', undefined], ['signature', 'Ai crede asta?'], ['clean', undefined]]);   // hook gol: rămâne cel principal
    expect(f.calls.assets.map((a) => a.kind)).toEqual(['video', 'video']);
    const p = await probe(OUT + f.calls.uploads[0].replaceAll('/', '_'));
    expect([p.width, p.height]).toEqual([1080, 1920]);
    expect(Math.abs(p.duration_s - sb.shots[0].duration_s)).toBeLessThan(0.15);
    expect(existsSync(WORK) ? readdirSync(WORK) : []).toEqual([]);
  }, 120_000);

  it('presetul implicit Headline: tăietura rămâne 16:9, titlul lui Claude pe cadru, o variantă headline', async () => {
    const f = fakes();
    const h = clipExtract({ ...f, tmpDir: WORK, log: () => {},
      transcribe: async () => ({ text: '', segments }),
      pick: async () => ({ cost_usd: 0.01, moments: [{ start_s: 2.2, end_s: 20, title: 'T', hook: 'H', headline: 'Am furat *săpunuri*', class: 'amuzant', caption: 'C', why: 'w' }] }) });
    await h(job({ file: 'uploads/episod.mp4', rights: 'Selly', avoid: [[30, 40]] }));
    const sb = f.calls.scripts[0] as { layout: string; preset: string; class: string; shots: { on_screen_text: string }[] };
    expect([sb.layout, sb.preset, sb.class, sb.shots[0].on_screen_text]).toEqual(['letterbox', 'headline', 'amuzant', 'Am furat *săpunuri*']);
    expect(f.calls.jobs.map((j) => [j.input.variant, (j.input.overrides as { subtitle_style: string }).subtitle_style])).toEqual([['headline', 'headline']]);   // fără headlines de la Claude: o singură variantă
    const p = await probe(OUT + f.calls.uploads[0].replaceAll('/', '_'));
    expect([p.width, p.height]).toEqual([1280, 720]);
  }, 120_000);

  it('format și avoid: rețeta ajunge la Claude, momentele din intervalele folosite ies', async () => {
    const f = fakes(); let seen: { format?: string; avoid?: [number, number][] } = {};
    const h = clipExtract({ ...f, tmpDir: WORK, log: () => {}, transcribe: async () => ({ text: '', segments }),
      pick: async (_t, o) => { if (!seen.format) seen = o; return { cost_usd: 0, moments: [
        { start_s: 2.2, end_s: 20, title: 'vechi', hook: 'h', headline: 'x', class: 'amuzant', caption: 'c', why: 'w' },
        { start_s: 40.1, end_s: 58, title: 'nou', hook: 'h', headline: 'x', class: 'amuzant', caption: 'c', why: 'w' }] }; } });
    const r = await h(job({ file: 'uploads/episod.mp4', rights: 'Selly', format: 'no context', avoid: [[0, 25]] }));
    expect(seen.format).toBe('no context'); expect(seen.avoid).toEqual([[0, 25]]);
    expect((r.output.moments as { title: string }[]).map((m) => m.title)).toEqual(['nou']);
    expect((f.calls.scripts[0] as { format: string }).format).toBe('no context');
  }, 120_000);

  it('CC3: tăietura 9:16 cu eșantioane fără față întreagă trece pe Headline (16:9), cu motivul în storyboard', async () => {
    const f = fakes();
    const h = clipExtract({ ...f, tmpDir: WORK, log: () => {}, faceCheck: async () => 3,
      transcribe: async () => ({ text: '', segments }),
      pick: async () => ({ cost_usd: 0, moments: [{ start_s: 2.2, end_s: 20, title: 'T', hook: 'h', hooks: ['h', 'h2', 'h3'], headline: 'Un *titlu*',
        headlines: ['Un *titlu*', 'Alt *titlu*', 'Al treilea *titlu*'], caption: 'c', why: 'w' }] }) });
    const r = await h(job({ file: 'uploads/episod.mp4', rights: 'Selly', preset: 'vertical' }));
    const sb = f.calls.scripts[0] as { preset: string; layout: string; framing_fallback: string; shots: { on_screen_text: string }[] };
    expect(sb.preset).toBe('headline'); expect(sb.layout).toBe('letterbox'); expect(sb.framing_fallback).toMatch(/3 eșantioane/);
    expect(sb.shots[0].on_screen_text).toBe('Un *titlu*');
    expect(f.calls.jobs.map((j) => [j.input.variant, (j.input.overrides as { hook_text?: string }).hook_text]))
      .toEqual([['headline', undefined], ['headline-2', 'Alt *titlu*'], ['headline-3', 'Al treilea *titlu*']]);   // 3 titluri diferite
    expect((r.output.moments as { fallback: string }[])[0].fallback).toMatch(/fără față/);
    const p = await probe(OUT + f.calls.uploads[0].replaceAll('/', '_'));
    expect(p.width! / p.height!).toBeCloseTo(16 / 9, 1);
  }, 120_000);

  it('CC3: un singur eșantion fără față (mâna la față) se tolerează: momentul rămâne 9:16', async () => {
    const f = fakes();
    const h = clipExtract({ ...f, tmpDir: WORK, log: () => {}, faceCheck: async () => 1,
      transcribe: async () => ({ text: '', segments }),
      pick: async () => ({ cost_usd: 0, moments: [{ start_s: 2.2, end_s: 20, title: 'T', hook: 'h', caption: 'c', why: 'w' }] }) });
    await h(job({ file: 'uploads/episod.mp4', rights: 'Selly', preset: 'vertical' }));
    expect((f.calls.scripts[0] as { preset: string }).preset).toBe('vertical');
    expect(f.calls.jobs.map((j) => j.input.variant)).toEqual(['headline', 'signature', 'clean']);
  }, 120_000);

  it('Claude dă mai puține momente decât s-au cerut: încă o cerere pentru rest, cu cele alese de evitat', async () => {
    const f = fakes(); const asks: { count: number; avoid?: [number, number][] }[] = [];
    const h = clipExtract({ ...f, tmpDir: WORK, log: () => {},
      transcribe: async () => ({ text: '', segments }),
      pick: async (_t, o) => { asks.push({ count: o.count, avoid: o.avoid }); return asks.length === 1
        ? { cost_usd: 0.1, moments: [{ start_s: 2.2, end_s: 20, title: 'Unu', hook: 'h', headline: 'Un *a*', caption: 'c', why: 'w' }] }
        : { cost_usd: 0.1, moments: [{ start_s: 3, end_s: 19, title: 'Dublură', hook: 'h', caption: 'c', why: 'w' }, { start_s: 40.1, end_s: 58, title: 'Doi', hook: 'h', headline: 'Doi *b*', caption: 'c', why: 'w' }] }; } });
    const r = await h(job({ file: 'uploads/episod.mp4', rights: 'Selly', count: 5 }));
    expect(asks.map((a) => a.count)).toEqual([5, 4]);
    expect(asks[1].avoid).toEqual([[1.85, expect.any(Number)]]);
    expect((r.output.moments as { title: string }[]).map((m) => m.title)).toEqual(['Unu', 'Doi']);
    expect(r.costUsd).toBeCloseTo(0.2);
  }, 120_000);
});
