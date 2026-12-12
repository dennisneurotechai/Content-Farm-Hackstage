// Test cap-coadă pentru handlerul montage.render, cu un MontageStore pe fișiere locale:
// cadre reale generate cu FFmpeg, cel mai nou asset pe cadru, muzica, urcarea și clipul actualizat,
// folderul temporar șters și la succes, și la eroare.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { latestPerShot, montageRender } from '../src/handlers/montage-render.js';
import { montageExportXml } from '../src/handlers/montage-export.js';
import type { Timeline } from '../../montage/src/timeline.ts';
import type { AssetRow, MontageStore } from '../src/montage-store.js';
import type { Job } from '../src/types.js';

const ROOT = fileURLToPath(new URL('../tmp/test-montage/', import.meta.url));
const FIX = `${ROOT}fixtures/`, OUT = `${ROOT}uploaded/`, WORK = `${ROOT}work/`;
const ff = (...a: string[]) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...a]);

/** Store fals: „bucket-ul” e folderul FIX, urcările merg în OUT. */
function fakeStore(assets: AssetRow[]) {
  const calls = { clips: [] as string[], updates: [] as { clipId: string; video_url: string }[], uploads: [] as string[], timeline: null as Timeline | null };
  const store: MontageStore = {
    async getStoryboard() { return { shots: [{ index: 1, duration_s: 2, dialogue: [{ line: 'Planul e pe mine.' }] }, { index: 2, duration_s: 2 }] }; },
    async listAssets() { return assets; },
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

describe('montage.export_xml', () => {
  it('după randare: pachetul Premiere din timeline-ul clipului, urcat lângă MP4, folder temporar șters', async () => {
    const { store, calls } = fakeStore([row('2', 'video', 1, 'scripts/s/shot-1/a.mp4', '2026-12-12T11:00'),
      row('3', 'video', 2, 'scripts/s/shot-2/b.mp4', '2026-12-12T11:00'), row('4', 'music', null, 'music/m.mp3', '2026-12-12T11:00')]);
    await expect(montageExportXml(store, WORK)(job({ clip_id: 'clip-1' }))).rejects.toThrow(/nu are timeline/);
    await montageRender(store, WORK)(job({ script_id: 's', variant: 'B' }));
    const r = await montageExportXml(store, WORK)({ ...job({ clip_id: 'clip-1' }), id: 'job-2', type: 'montage.export_xml' });
    expect(r).toMatchObject({ costUsd: 0, output: { clip_id: 'clip-1', variant: 'B', zip_url: 'clips/clip-1/B-premiere.zip' } });
    expect(calls.uploads).toContain('clips/clip-1/B-premiere.zip');
    const list = execFileSync('unzip', ['-Z1', `${OUT}clips_clip-1_B-premiere.zip`]).toString();
    for (const f of ['proiect.xml', 'media/cadru-1.mp4', 'media/cadru-2.mp4', 'media/muzica.mp3', 'media/eticheta-ai-1.png', 'subtitrari.srt'])
      expect(list).toContain(`premiere/${f}`);
    expect(existsSync(`${WORK}job-2`)).toBe(false);
  }, 60_000);
});
