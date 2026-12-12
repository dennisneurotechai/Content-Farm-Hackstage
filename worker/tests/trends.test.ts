// Testele modulului de trend (partea pură): scorul pe cont, filtrul de vârstă după timestamp (nu după ordinea listei),
// potențialul „în creștere”, sunetele comune la două conturi și rândurile pentru tabela trends.
import { describe, expect, it } from 'vitest';
import { hashtags, median, risingSounds, scoreAccount, soundOf, trendRow, type TikTokEntry } from '../src/trends.js';

const NOW = 1_800_000_000;
const e = (id: string, hAgo: number, views: number, extra: Partial<TikTokEntry> = {}): TikTokEntry => ({ id, uploader: 'cont', timestamp: NOW - hAgo * 3600,
  view_count: views, like_count: views / 10, comment_count: views / 100, repost_count: views / 50, save_count: views / 100, description: 'Text #Selly #hackstage', ...extra });

describe('trends', () => {
  it('scorul: clipul nou care bate mediana e „în creștere” și primul; cele vechi și mici ies', () => {
    const v = scoreAccount([e('vechi-fixat', 24 * 30, 900_000), e('a', 200, 50_000), e('b', 150, 60_000), e('c', 100, 55_000), e('nou', 10, 400_000), e('mic', 5, 500)], NOW);
    expect(v.map((x) => x.id)).toEqual(['a', 'b', 'c', 'nou']);              // fixatul de acum o lună și cel sub 1000 de vizualizări ies
    const nou = v.find((x) => x.id === 'nou')!;
    expect(nou.potential).toBe('în creștere');
    expect(nou.views_per_hour).toBe(40_000);
    expect(nou.outperformance).toBeCloseTo(400_000 / 57_500, 2);             // mediana pe toate cele 6 citite
    expect(Math.max(...v.map((x) => x.score))).toBe(nou.score);
    expect(nou.score).toBeGreaterThan(70); expect(nou.score).toBeLessThanOrEqual(100);
    expect(nou.hashtags).toEqual(['selly', 'hackstage']);
  });

  it('sunetele: doar cele de la cel puțin două conturi; „original sound” nu e sunet de trend', () => {
    expect(soundOf({ id: '1', track: 'original sound' })).toBeNull();
    expect(soundOf({ id: '1', track: 'Piesa', artists: ['Artist'] })).toBe('Piesa · Artist');
    const a = scoreAccount([e('1', 10, 10_000, { track: 'Piesa', artists: ['X'], uploader: 'a' })], NOW);
    const b = scoreAccount([e('2', 20, 20_000, { track: 'Piesa', artists: ['X'], uploader: 'b' }), e('3', 20, 20_000, { track: 'Alta', uploader: 'b' })], NOW);
    const s = risingSounds([...a, ...b]);
    expect(s.map((x) => [x.sound, x.accounts])).toEqual([['Piesa · X', ['a', 'b']]]);
  });

  it('rândul din trends: numele fără hashtag-uri, sursa = linkul clipului, cifrele în structure', () => {
    const [v] = scoreAccount([e('9', 10, 20_000)], NOW);
    const row = trendRow(v, '2026-12-12T17:00:00Z');
    expect(row.name).toBe('Text'); expect(row.source_url).toBe('https://www.tiktok.com/@cont/video/9');
    expect(row.structure.type).toBe('video'); expect(row.structure.metrics.views).toBe(20_000);
    expect(trendRow({ ...v, description: 'Need a ride?🤪 ❄️' }, 'x').name).toBe('Need a ride?');
    expect(trendRow({ ...v, description: '🏃🏽‍♀️‍➡️' }, 'x').name).toBe('Clip @cont');
    expect(median([3, 1, 2, 10])).toBe(2.5); expect(hashtags('#Ăla #ăla #b_2')).toEqual(['ăla', 'b_2']);
  });
});

import { trendsScan } from '../src/handlers/trends-scan.js';
import type { TrendRow, TrendStore } from '../src/trend-store.js';
import type { Job } from '../src/types.js';

describe('trends.scan', () => {
  it('un cont care pică intră în notes; restul se scrie, cel mai bun primul', async () => {
    const written: TrendRow[] = [];
    const store: TrendStore = { async accounts() { return ['a', 'stricat']; }, async upsert(rows) { written.push(...rows); return { inserted: rows.length, updated: 0 }; } };
    const list = async (a: string) => { if (a === 'stricat') throw new Error('x\nERROR: cont inexistent'); return [e('1', 10, 300_000, { uploader: 'a' }), e('2', 100, 20_000, { uploader: 'a' })]; };
    const job = { id: 'j', type: 'trends.scan', input: {} } as unknown as Job;
    const r = await trendsScan(store, list, () => NOW * 1000)(job);
    expect(r.output.notes).toEqual(['@stricat: ERROR: cont inexistent']);
    expect(written.map((w) => w.source_url)).toEqual(['https://www.tiktok.com/@a/video/1', 'https://www.tiktok.com/@a/video/2']);
    expect(r.costUsd).toBe(0);
  });
});
