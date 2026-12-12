// Teste pentru edit.apply (src/handlers/edit-apply.ts): editare pe reguli → variantă nouă randată,
// cerere de generare → needs_generation, text neînțeles fără Claude → failed, cu Claude (fals) → done și cost.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { editApply, nextVariant } from '../src/handlers/edit-apply.js';
import type { EditStore } from '../src/edit-store.js';
import type { MontageStore } from '../src/montage-store.js';
import type { Job } from '../src/types.js';

const ROOT = fileURLToPath(new URL('../tmp/test-edit/', import.meta.url));
const ff = (...a: string[]) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...a]);

function stores(prompt: string) {
  const edit = { id: 'e1', clip_id: 'c-A', prompt, status: 'queued' } as Record<string, unknown>;
  const renders: { variant: string; overrides: unknown }[] = [];
  const montage: MontageStore = {
    async getStoryboard() { return { music: { asset: 'music/m.mp3' }, shots: [{ index: 1, duration_s: 2 }, { index: 2, duration_s: 2 }, { index: 3, duration_s: 2, cut_in: { type: 'smash' } }] }; },
    async listAssets() { return [1, 2, 3].map((i) => ({ id: `a${i}`, kind: 'video', shot_index: i, url: `v${i}.mp4`, created_at: 'x' }))
      .concat([{ id: 'm', kind: 'music', shot_index: null as unknown as number, url: 'music/m.mp3', created_at: 'x' }]); },
    async download(src, dest) { copyFileSync(`${ROOT}${src.split('/').pop()}`, dest); },
    async upload() {},
    async insertAsset() {},
    async findOrCreateClip(_s, v) { renders.push({ variant: v, overrides: null }); return `c-${v}`; },
    async updateClip(_id, f) { renders[renders.length - 1].overrides = f.timeline.overrides ?? null; },
    async getClip() { throw new Error('nefolosit'); },
  };
  const edits: EditStore = {
    async getEdit() { return { ...edit } as never; },
    async updateEdit(_id, f) { Object.assign(edit, f); },
    async getClip() { return { script_id: 's1', variant: 'A', timeline: { overrides: { subtitles: false } } as never }; },
    async listVariants() { return ['A', 'B']; },
  };
  return { montage, edits, edit, renders };
}
const job: Job = { id: 'j1', type: 'edit.apply', input: { edit_id: 'e1' }, status: 'running', provider: 'lab', model: null,
  attempts: 1, max_attempts: 3, script_id: null, clip_id: null, avatar_id: null };

beforeAll(() => {
  rmSync(ROOT, { recursive: true, force: true }); mkdirSync(ROOT, { recursive: true });
  for (const i of [1, 2, 3]) ff('-f', 'lavfi', '-i', 'testsrc2=s=720x1280:r=30:d=2.5', '-f', 'lavfi', '-i', 'sine=d=2.5', '-shortest', `${ROOT}v${i}.mp4`);
  ff('-f', 'lavfi', '-i', 'sine=f=220:d=20', `${ROOT}m.mp3`);
}, 60_000);

describe('edit.apply', () => {
  it('„fără muzică, alt hook”: variantă nouă C, overrides cumulate peste cele ale clipului, fără cost', async () => {
    const { montage, edits, edit, renders } = stores('fără muzică, alt hook');
    const r = await editApply({ edits, montage, tmpDir: `${ROOT}work/` })(job);
    expect(r.costUsd).toBe(0);
    expect(renders).toEqual([{ variant: 'C', overrides: { subtitles: false, music: null, shot_order: [3, 1, 2] } }]);
    expect(edit).toMatchObject({ status: 'done', result_clip_id: 'c-C', note: 'fără muzică, alt hook' });
  }, 60_000);

  it('cere generare nouă: needs_generation, fără randare', async () => {
    const { montage, edits, edit, renders } = stores('refă cadrul 2 cu alt decor');
    await editApply({ edits, montage, tmpDir: `${ROOT}work/` })(job);
    expect(edit.status).toBe('needs_generation'); expect(renders).toEqual([]);
  });

  it('text neînțeles fără cheia Claude: failed cu mesaj clar', async () => {
    const { montage, edits, edit } = stores('fă-l mai dramatic');
    await expect(editApply({ edits, montage, tmpDir: `${ROOT}work/` })(job)).rejects.toThrow(/ANTHROPIC_API_KEY/);
    expect(edit).toMatchObject({ status: 'failed' });
  });

  it('text neînțeles cu Claude: overrides-urile lui, nota și costul', async () => {
    const { montage, edits, edit, renders } = stores('fă-l mai dramatic');
    const claude = async () => ({ overrides: { subtitles: false, hook_text: 'Acum sau niciodată' }, needs_generation: false, note: 'hook mai tare', cost_usd: 0.002 });
    const r = await editApply({ edits, montage, tmpDir: `${ROOT}work/`, claude })(job);
    expect(r.costUsd).toBe(0.002);
    expect(renders[0]).toEqual({ variant: 'C', overrides: { subtitles: false, hook_text: 'Acum sau niciodată' } });
    expect(edit).toMatchObject({ status: 'done', note: 'hook mai tare' });
  }, 60_000);

  it('nextVariant: prima literă liberă', () => {
    expect(nextVariant(['A', 'C'])).toBe('B');
    expect(() => nextVariant([...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'])).toThrow(/A–Z/);
  });
});
