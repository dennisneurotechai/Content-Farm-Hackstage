// Test cap-coadă pentru handlerul montage.render, cu un MontageStore pe fișiere locale:
// cadre reale generate cu FFmpeg, cel mai nou asset pe cadru, muzica, urcarea și clipul actualizat,
// folderul temporar șters și la succes, și la eroare.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { latestPerShot, montageRender } from '../src/handlers/montage-render.js';
import { montageExportXml } from '../src/handlers/montage-export.js';
import type { Storyboard, Timeline } from '../../montage/src/timeline.ts';
import type { SfxClient } from '../src/sfx.js';
import type { AssetRow, MontageStore } from '../src/montage-store.js';
import type { Job } from '../src/types.js';

const ROOT = fileURLToPath(new URL('../tmp/test-montage/', import.meta.url));
const FIX = `${ROOT}fixtures/`, OUT = `${ROOT}uploaded/`, WORK = `${ROOT}work/`;
const ff = (...a: string[]) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...a]);

/** Store fals: „bucket-ul” e folderul FIX, urcările merg în OUT. */
function fakeStore(assets: AssetRow[], sb: Storyboard = { shots: [{ index: 1, duration_s: 2, dialogue: [{ line: 'Planul e pe mine.' }] }, { index: 2, duration_s: 2 }] }) {
  const calls = { clips: [] as string[], updates: [] as { clipId: string; video_url: string }[], uploads: [] as string[], timeline: null as Timeline | null,
    inserted: [] as { shot_index: number | null; kind: string; url: string; meta: Record<string, unknown> }[] };
  const store: MontageStore = {
    async getStoryboard() { return structuredClone(sb); },
    async listAssets() { return assets; },
    async insertAsset(r) {                                               // efectul generat devine asset (îl vede următoarea citire)
      calls.inserted.push(r); assets.push({ id: `sfx-${r.shot_index}`, kind: r.kind, shot_index: r.shot_index, url: r.url, created_at: '2026-12-12T13:00' });
      copyFileSync(`${FIX}sfx.mp3`, `${FIX}${r.url.split('/').pop()}`);
    },
    async download(src, dest) { copyFileSync(FIX + src.split('/').pop(), dest); },
    async upload(path, file) { mkdirSync(OUT, { recursive: true }); copyFileSync(file, OUT + path.replaceAll('/', '_')); calls.uploads.push(path); },
    async findOrCreateClip(s, v) { calls.clips.push(`${s}:${v}`); return 'clip-1'; },
    async updateClip(clipId, f) { calls.updates.push({ clipId, video_url: f.video_url }); calls.timeline = f.timeline; },
    async getClip(id) { return { id, variant: 'B', timeline: calls.timeline }; },
  };
  return { store, calls };
}
const job = (input: Record<string, unknown>): Job => ({ id: 'job-1', type: 'montage.render', input, status: 'running',
  provider: null, model: null, attempts: 1, max_attempts: 3, script_id: null, clip_id: null, avatar_id: null });
const row = (id: string, kind: string, shot: number | null, url: string, at: string): AssetRow => ({ id, kind, shot_index: shot, url, created_at: at });

beforeAll(() => {
  rmSync(ROOT, { recursive: true, force: true }); mkdirSync(FIX, { recursive: true });
  ff('-f', 'lavfi', '-i', 'testsrc2=s=1280x720:r=25:d=2', '-f', 'lavfi', '-i', 'sine=d=2', '-shortest', `${FIX}a.mp4`);
  ff('-f', 'lavfi', '-i', 'testsrc=s=720x1280:r=30:d=3', `${FIX}b.mp4`);
  ff('-f', 'lavfi', '-i', 'color=red:s=720x1280:d=2', `${FIX}old.mp4`);
  ff('-f', 'lavfi', '-i', 'sine=f=220:d=10', `${FIX}m.mp3`);
  ff('-f', 'lavfi', '-i', 'anoisesrc=d=3:c=brown:a=0.2', `${FIX}sfx.mp3`);
}, 60_000);

describe('latestPerShot', () => {
  it('ia cel mai nou video pe fiecare cadru, ignoră alte tipuri și cadrele goale', () => {
    const r = latestPerShot([row('1', 'video', 1, 'old', '2026-12-12T10:00'), row('2', 'video', 1, 'new', '2026-12-12T11:00'),
      row('3', 'image', 1, 'img', '2026-12-12T12:00'), row('4', 'video', null, 'x', '2026-12-12T12:00')], 'video');
    expect(r.map((x) => x.url)).toEqual(['new']);
  });
});

describe('montage.render', () => {
  it('randează, urcă în clips/<id>/<variant>.mp4, actualizează clipul și șterge folderul temporar', async () => {
    const { store, calls } = fakeStore([
      row('1', 'video', 1, 'old.mp4', '2026-12-12T10:00'), row('2', 'video', 1, 'scripts/s/shot-1/a.mp4', '2026-12-12T11:00'),
      row('3', 'video', 2, 'media/scripts/s/shot-2/b.mp4', '2026-12-12T11:00'), row('4', 'music', null, 'music/m.mp3', '2026-12-12T11:00'),
    ]);
    const r = await montageRender(store, WORK)(job({ script_id: 's', variant: 'B' }));
    expect(r.costUsd).toBe(0);
    expect(r.output).toMatchObject({ clip_id: 'clip-1', video_url: 'clips/clip-1/B.mp4', shots: 2, music: true, duration_s: 3.7 });   // a.mp4 are 2 s: fără primele 0,3 s rămân 1,7
    expect(calls.clips).toEqual(['s:B']);
    expect(calls.updates).toEqual([{ clipId: 'clip-1', video_url: 'clips/clip-1/B.mp4' }]);
    const v = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'json',
      `${OUT}clips_clip-1_B.mp4`]).toString()).streams[0];
    expect([v.width, v.height]).toEqual([1080, 1920]);
    expect(existsSync(`${WORK}job-1`)).toBe(false);
  }, 60_000);

  it('variantă: alt hook (cadrul 2 primul), fără muzică; overrides păstrate în timeline', async () => {
    const { store, calls } = fakeStore([row('2', 'video', 1, 'a.mp4', '2026-12-12T11:00'), row('3', 'video', 2, 'b.mp4', '2026-12-12T11:00'),
      row('4', 'music', null, 'music/m.mp3', '2026-12-12T11:00')]);
    let saved: unknown;
    store.updateClip = async (_id, f) => { saved = f.timeline; };
    const r = await montageRender(store, WORK)(job({ script_id: 's', variant: 'C', overrides: { shot_order: [2, 1], hook_text: 'Hook nou', music: null } }));
    expect(r.output).toMatchObject({ variant: 'C', music: false, video_url: 'clips/clip-1/C.mp4' });
    expect(calls.clips).toEqual(['s:C']);
    const tl = saved as { overrides: object; tracks: { kind: string; items: { shot_index?: number; text?: string }[] }[] };
    expect(tl.tracks.find((t) => t.kind === 'video')!.items.map((i) => i.shot_index)).toEqual([2, 1]);
    expect(tl.tracks.find((t) => t.kind === 'text')!.items[0].text).toBe('Hook nou');
    expect(tl.tracks.find((t) => t.kind === 'music')!.items).toEqual([]);
    expect(tl.overrides).toEqual({ shot_order: [2, 1], hook_text: 'Hook nou', music: null });
  }, 60_000);

  it('overrides greșite: eroare înainte de orice descărcare', async () => {
    const { store, calls } = fakeStore([]);
    await expect(montageRender(store, WORK)(job({ script_id: 's', overrides: { hook: 'x' } }))).rejects.toThrow(/necunoscute/);
    expect(calls.clips).toEqual([]);
  });

  it('fără video: eroare clară, folderul temporar șters', async () => {
    const { store } = fakeStore([row('4', 'music', null, 'music/m.mp3', '2026-12-12T11:00')]);
    await expect(montageRender(store, WORK)(job({ script_id: 's' }))).rejects.toThrow(/niciun video/);
    expect(readdirSync(WORK)).toEqual([]);
  });

  it('fără script_id: eroare', async () => {
    await expect(montageRender(fakeStore([]).store, WORK)(job({}))).rejects.toThrow(/script_id/);
  });
});

describe('montage.render: efecte sonore, card final, analize (M2d–M2g, M3c)', () => {
  const sb: Storyboard = { shots: [{ index: 1, duration_s: 1.5, sfx: 'neon care bâzâie', sfx_prompt: 'buzzing neon' }, { index: 2, duration_s: 2, sfx: 'pași pe beton', sfx_prompt: 'steps' }],
    cta: { text: 'Ia-ți bilet de pe beachplease.ro' } };
  const gen = () => {
    const asked: string[] = [];
    const client: SfxClient = { async generate(text, d) { asked.push(`${text}:${d}`); return { audio: Buffer.from('mp3'), credits: d * 40, costUsd: d * 0.002 }; } };
    return { client, asked };
  };

  it('generează doar efectele lipsă, o singură dată; costul intră în job; cardul final la capăt; sunetul la -14 LUFS', async () => {
    const assets = [row('a1', 'video', 1, 'scripts/s/a.mp4', '2026-12-12T10:00'), row('b2', 'video', 2, 'scripts/s/b.mp4', '2026-12-12T10:00'),
      row('x2', 'sfx', 2, 'scripts/s/sfx/shot-2.mp3', '2026-12-12T10:00')];
    copyFileSync(`${FIX}sfx.mp3`, `${FIX}shot-2.mp3`);
    const { store, calls } = fakeStore(assets, sb);
    const { client, asked } = gen();
    const r = await montageRender(store, WORK, { sfx: client })(job({ script_id: 's1' }));
    expect(asked).toEqual(['buzzing neon:2.5']);                    // cadrul 2 avea deja efect: nu se mai cumpără
    expect(calls.inserted.map((x) => [x.shot_index, x.kind])).toEqual([[1, 'sfx']]);
    expect(calls.inserted[0].url).toMatch(/^scripts\/s1\/sfx\/shot-1-\d+\.mp3$/);
    expect(r.costUsd).toBeCloseTo(0.005);
    expect(r.output.sfx).toEqual([1, 2]);
    expect(r.output.end_card).toBe(true);
    expect(calls.uploads).toContain('clips/clip-1/A-card.mp4');
    const v = calls.timeline!.tracks[0].items;
    expect(v[v.length - 1].card).toBe(true);
    expect(calls.timeline!.tracks.find((t) => t.kind === 'sfx')!.items.map((x) => x.shot_index)).toEqual([1, 2]);
    expect(Math.abs((r.output.lufs as number) + 14)).toBeLessThanOrEqual(1);
    // a doua randare: nimic nou de cumpărat
    const again = await montageRender(store, WORK, { sfx: client })(job({ script_id: 's1', variant: 'B' }));
    expect(asked).toHaveLength(1); expect(again.costUsd).toBe(0);
  }, 180_000);

  it('varianta fără efecte și fără card: nu generează, nu pune card', async () => {
    const { store, calls } = fakeStore([row('a1', 'video', 1, 'scripts/s/a.mp4', '2026-12-12T10:00')], sb);
    const { client, asked } = gen();
    const r = await montageRender(store, WORK, { sfx: client })(job({ script_id: 's1', overrides: { sfx: false, end_card: false } }));
    expect(asked).toEqual([]); expect(r.output.end_card).toBe(false); expect(r.output.sfx).toEqual([]);
    expect(calls.timeline!.tracks[0].items.some((v) => v.card)).toBe(false);
  }, 180_000);
});

describe('montage.export_xml', () => {
  it('după randare: pachetul Premiere din timeline-ul clipului, urcat lângă MP4, folder temporar șters', async () => {
    const { store, calls } = fakeStore([row('2', 'video', 1, 'scripts/s/shot-1/a.mp4', '2026-12-12T11:00'),
      row('3', 'video', 2, 'scripts/s/shot-2/b.mp4', '2026-12-12T11:00'), row('4', 'music', null, 'music/m.mp3', '2026-12-12T11:00')]);
    await expect(montageExportXml(store, WORK)(job({ clip_id: 'clip-1' }))).rejects.toThrow(/nu are timeline/);
    await montageRender(store, WORK, { analyze: false })(job({ script_id: 's', variant: 'B' }));   // subtitrările din storyboard: SRT-ul există
    const r = await montageExportXml(store, WORK)({ ...job({ clip_id: 'clip-1' }), id: 'job-2', type: 'montage.export_xml' });
    expect(r).toMatchObject({ costUsd: 0, output: { clip_id: 'clip-1', variant: 'B', zip_url: 'clips/clip-1/B-premiere.zip' } });
    expect(calls.uploads).toContain('clips/clip-1/B-premiere.zip');
    const list = execFileSync('unzip', ['-Z1', `${OUT}clips_clip-1_B-premiere.zip`]).toString();
    for (const f of ['proiect.xml', 'media/cadru-1.mp4', 'media/cadru-2.mp4', 'media/muzica.mp3', 'media/eticheta-ai-1.png', 'subtitrari.srt'])
      expect(list).toContain(`premiere/${f}`);
    expect(existsSync(`${WORK}job-2`)).toBe(false);
  }, 60_000);
  it('cu linkuri publice: video-urile nu intră în arhivă, vin scripturile de descărcare și lista de linkuri', async () => {
    const { store } = fakeStore([row('2', 'video', 1, 'scripts/s/shot-1/a.mp4', '2026-12-12T11:00'), row('4', 'music', null, 'music/m.mp3', '2026-12-12T11:00')]);
    const linked = { ...store, publicUrl: (src: string) => `https://cdn.test/media/${src}` };
    await montageRender(linked, WORK, { analyze: false })(job({ script_id: "s", variant: "B" }));
    const r = await montageExportXml(linked, WORK)({ ...job({ clip_id: 'clip-1' }), id: 'job-3', type: 'montage.export_xml' });
    expect(r.output.media).toBe('linkuri');
    const list = execFileSync('unzip', ['-Z1', `${OUT}clips_clip-1_B-premiere.zip`]).toString();
    for (const f of ['proiect.xml', 'descarca-media.sh', 'descarca-media.ps1', 'LINKURI.txt', 'media/eticheta-ai-1.png']) expect(list).toContain(`premiere/${f}`);
    expect(list).not.toContain('cadru-1.mp4');
    const links = execFileSync('unzip', ['-p', `${OUT}clips_clip-1_B-premiere.zip`, 'premiere/LINKURI.txt']).toString();
    expect(links).toContain('media/cadru-1.mp4\thttps://cdn.test/media/scripts/s/shot-1/a.mp4');
    const xml = execFileSync('unzip', ['-p', `${OUT}clips_clip-1_B-premiere.zip`, 'premiere/proiect.xml']).toString();
    expect(xml).toContain('cadru-1.mp4');                                   // XML-ul trimite la același nume, în media/
  }, 60_000);
});
