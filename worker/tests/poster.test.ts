// Testele posterului (src/poster.ts): calea lângă MP4 și WebP-ul real scos cu ffmpeg dintr-un clip generat local.
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, statSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makePoster, posterPath } from '../src/poster.js';
import { POSTER } from '../src/constants.js';

describe('posterPath', () => {
  it('pune sufixul în locul lui .mp4', () => expect(posterPath('clips/x/A.mp4')).toBe(`clips/x/A${POSTER.suffix}`));
  it('păstrează query-ul', () => expect(posterPath('https://h/m/A.mp4?v=2')).toBe(`https://h/m/A${POSTER.suffix}?v=2`));
  it('refuză ce nu e mp4', () => expect(() => posterPath('a.mov')).toThrow());
});

describe('makePoster', () => {
  const dir = mkdtempSync(join(tmpdir(), 'poster-'));
  const clip = (name: string, s: number) => {                     // clip de test 360×640, s secunde
    const f = join(dir, name);
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', `testsrc=size=360x640:rate=25:duration=${s}`, '-pix_fmt', 'yuv420p', f]);
    return f;
  };
  it('scrie un WebP de lățimea din POSTER', async () => {
    const out = join(dir, 'p.webp'); await makePoster(clip('a.mp4', 2), out);
    expect(readFileSync(out).subarray(8, 12).toString()).toBe('WEBP');
    const w = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width', '-of', 'csv=p=0', out]).toString().trim();
    expect(Number(w)).toBe(POSTER.width);
  });
  it('merge și pe un clip mai scurt decât atS', async () => {
    const out = join(dir, 'q.webp'); await makePoster(clip('b.mp4', 0.2), out);
    expect(statSync(out).size).toBeGreaterThan(0);
    rmSync(dir, { recursive: true, force: true });
  });
});
