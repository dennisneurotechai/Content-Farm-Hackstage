// Teste pentru runOnce (src/runner.ts) cu o coadă în memorie, fără Supabase.
import { describe, expect, it } from 'vitest';
import { runOnce } from '../src/runner.js';
import { createHandlers } from '../src/handlers/index.js';
import type { MontageStore } from '../src/montage-store.js';
import type { Finish, Queue } from '../src/queue.js';
import type { Job } from '../src/types.js';

/** Coadă falsă: ține joburile într-o listă și notează ce s-a închis. */
function fakeQueue(jobs: Partial<Job>[]) {
  const finished: { id: string; r: Finish }[] = [];
  const asked: string[][] = [];
  const q: Queue = {
    async claim(_w, types) {
      asked.push(types);
      const i = jobs.findIndex((j) => types.includes(j.type!));
      return i < 0 ? null : ({ attempts: 1, max_attempts: 3, input: {}, ...jobs.splice(i, 1)[0] } as Job);
    },
    async finish(id, r) { finished.push({ id, r }); },
    async requeueStale() { return 0; },
  };
  return { q, finished, asked };
}
const quiet = () => {};
const handlers = createHandlers({ montage: {} as MontageStore, tmpDir: '/nu-se-foloseste' });

describe('runOnce', () => {
  it('coadă goală → idle', async () => {
    const { q } = fakeQueue([]);
    expect(await runOnce(q, handlers, 'w', 30, quiet)).toBe('idle');
  });

  it('cere din coadă doar tipurile din registru', async () => {
    const { q, asked } = fakeQueue([{ id: '1', type: 'image.generate' }]);
    expect(await runOnce(q, handlers, 'w', 30, quiet)).toBe('idle');
    expect(asked[0]).toEqual(Object.keys(handlers));
  });

  it('noop reușit → finish cu output și cost 0', async () => {
    const { q, finished } = fakeQueue([{ id: '1', type: 'noop', input: { a: 1 } }]);
    expect(await runOnce(q, handlers, 'w', 30, quiet)).toBe('done');
    expect(finished[0].id).toBe('1');
    expect(finished[0].r.error).toBeUndefined();
    expect(finished[0].r.costUsd).toBe(0);
    expect(finished[0].r.output).toMatchObject({ echo: { a: 1 } });
  });

  it('handler care aruncă → finish cu eroarea și amânarea', async () => {
    const { q, finished } = fakeQueue([{ id: '2', type: 'noop', input: { fail: true } }]);
    expect(await runOnce(q, handlers, 'w', 45, quiet)).toBe('failed');
    expect(finished[0].r.error).toMatch(/eșec cerut/);
    expect(finished[0].r.retrySeconds).toBe(45);
  });
});
