// Testele modulului de trend (partea pură): scorul pe cont, filtrul de vârstă după timestamp (nu după ordinea listei),
// potențialul „în creștere”, sunetele comune la două conturi și rândurile pentru tabela trends.
import { describe, expect, it } from 'vitest';
import { coverOf, hashtags, median, risingSounds, scoreAccount, soundOf, trendRow, type TikTokEntry } from '../src/trends.js';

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
    const store: TrendStore = { async accounts() { return ['a', 'stricat']; }, async setting() { return ''; }, async upsert(rows) { written.push(...rows); return { inserted: rows.length, updated: 0 }; } };
    const list = async (a: string) => { if (a === 'stricat') throw new Error('x\nERROR: cont inexistent'); return [e('1', 10, 300_000, { uploader: 'a' }), e('2', 100, 20_000, { uploader: 'a' })]; };
    const job = { id: 'j', type: 'trends.scan', input: {} } as unknown as Job;
    const r = await trendsScan({ store, list, now: () => NOW * 1000 })(job);
    expect(r.output.notes).toEqual(['@stricat: ERROR: cont inexistent']);
    expect(written.map((w) => w.source_url)).toEqual(['https://www.tiktok.com/@a/video/1', 'https://www.tiktok.com/@a/video/2']);
    expect(r.costUsd).toBe(0);
  });

  it('copertele lipsă din scanările vechi: din clipurile citite acum, altfel prin cover(url); fără copertă, rândul rămâne', async () => {
    const set: Record<string, string> = {};
    const store: TrendStore = { async accounts() { return ['a']; }, async setting() { return ''; }, async upsert(rows) { return { inserted: rows.length, updated: 0 }; },
      async missingCovers() { return [{ id: 'r1', source_url: 'https://www.tiktok.com/@a/video/1', structure: { type: 'video', score: 5 } },
        { id: 'r2', source_url: 'https://t/vechi', structure: { type: 'video' } }, { id: 'r3', source_url: 'https://t/sters', structure: { type: 'video' } }]; },
      async setCover(id, structure, cover) { set[id] = cover; expect(structure.type).toBe('video'); } };
    const list = async () => [e('1', 10, 300_000, { uploader: 'a', thumbnails: [{ id: 'cover', url: 'https://cdn/1.jpg' }] })];
    const r = await trendsScan({ store, list, now: () => NOW * 1000, cover: async (u) => (u.endsWith('vechi') ? 'https://cdn/v.jpg' : null) })({ id: 'j', type: 'trends.scan', input: {} } as unknown as Job);
    expect(set).toEqual({ r1: 'https://cdn/1.jpg', r2: 'https://cdn/v.jpg' });
    expect(r.output.covers_filled).toBe(2);
  });
});

import { fromApify, parseQueries } from '../src/apify.js';

describe('radarul pe tot TikTok-ul (Apify) și clasificarea', () => {
  it('căutările din settings: RO implicit, int: pentru internațional, # scos', () => {
    expect(parseQueries('#selly, int:#fyp', 'ro:emisiune podcast, int:podcast clips')).toEqual([
      { kind: 'hashtag', value: 'selly', region: 'RO' }, { kind: 'hashtag', value: 'fyp', region: 'INT' },
      { kind: 'search', value: 'emisiune podcast', region: 'RO' }, { kind: 'search', value: 'podcast clips', region: 'INT' }]);
  });

  it('clipurile din hashtag-uri se compară cu urmăritorii autorului; clasa și rețeta lui Claude intră în structure', async () => {
    const it0 = { id: 'x1', text: 'POV: #fyp', createTime: NOW - 5 * 3600, webVideoUrl: 'https://t/x1', playCount: 300_000, diggCount: 30_000,
      shareCount: 3000, commentCount: 500, collectCount: 2000, authorMeta: { name: 'mic', fans: 10_000 }, musicMeta: { musicName: 'Piesa', musicAuthor: 'X', musicOriginal: false } };
    expect(fromApify(it0, 'INT', 'hashtag:#fyp')?.followers).toBe(10_000);
    expect(fromApify({ ...it0, videoMeta: { duration: 20, coverUrl: 'https://cdn/c.jpg' } }, 'RO', 's')?.cover).toBe('https://cdn/c.jpg');
    const written: TrendRow[] = [];
    const store: TrendStore = { async accounts() { return []; }, async setting(k) { return k === 'trend_hashtags' ? 'int:#fyp' : ''; },
      async upsert(rows) { written.push(...rows); return { inserted: rows.length, updated: 0 }; } };
    const job = { id: 'j', type: 'trends.scan', input: {} } as unknown as Job;
    const r = await trendsScan({ store, now: () => NOW * 1000,
      // al doilea clip: un cont de 607 urmăritori (cazul din 13 dec), care nu trebuie să intre deloc
      apify: { token: 't', search: async (_t, q) => q.flatMap((x) => [fromApify(it0, x.region, `hashtag:#${x.value}`)!, fromApify({ ...it0, id: 'tiny', webVideoUrl: 'https://t/tiny', authorMeta: { name: 'mic', fans: 607 } }, x.region, `hashtag:#${x.value}`)!]) },
      classify: async (v) => ({ cost_usd: 0.02, classes: v.map((x) => ({ url: x.url, class: 'format' as const, recipe: 'hook 0–2 s POV', hook_type: 'POV', reuse: 'da', relevant: true })) }) })(job);
    const s = written[0].structure as { class: string; region: string; source: string; metrics: { outperformance: number }; why: string };
    expect([s.class, s.region, s.source]).toEqual(['format', 'INT', 'hashtag:#fyp']);
    expect(written.filter((w) => w.structure.type === 'video').map((w) => w.source_url)).toEqual(['https://t/x1']);   // contul de 607 urmăritori a ieșit
    expect(s.metrics.outperformance).toBe(15);                            // 300 mii vizualizări față de pragul de 20 mii (autorul are doar 10 mii)
    expect(s.why).toMatch(/urmăritorii autorului/);
    expect(r.costUsd).toBe(0.02);
  });

describe('copertele clipurilor (anteprima din Trenduri)', () => {
  it('coverOf: Apify înainte, apoi cover / originCover din yt-dlp, altfel prima, altfel null; ajunge în structure.cover', () => {
    expect(coverOf({ id: '1', cover: 'a', thumbnails: [{ id: 'cover', url: 'b' }] })).toBe('a');
    expect(coverOf({ id: '1', thumbnails: [{ id: 'dynamicCover', url: 'd' }, { id: 'originCover', url: 'o' }, { id: 'cover', url: 'c' }] })).toBe('c');
    expect(coverOf({ id: '1', thumbnails: [{ id: 'dynamicCover', url: 'd' }, { id: 'originCover', url: 'o' }] })).toBe('o');
    expect(coverOf({ id: '1', thumbnails: [{ url: 'x' }] })).toBe('x');
    expect(coverOf({ id: '1' })).toBeNull();
    const [v] = scoreAccount([{ id: '9', timestamp: Math.floor(Date.now() / 1000) - 3600, view_count: 5000, thumbnails: [{ id: 'cover', url: 'https://cdn/9.jpg' }] }], Math.floor(Date.now() / 1000));
    expect(trendRow(v, 'x').structure.cover).toBe('https://cdn/9.jpg');
  });
});
});

import { parseCategories, sourcesFor } from '../src/trend-categories.js';
import { sourceOf } from '../src/apify.js';

describe('categoriile radarului (settings.trend_categories)', () => {
  const raw = JSON.stringify([
    { id: 'muzica', label: 'Muzică', on: true, hashtags: ['ro:#muzicaromaneasca'], searches: ['ro:piesa noua'], accounts: [] },
    { id: 'artisti', label: 'Artiști', on: true, hashtags: [], searches: [], accounts: ['@inna'] },
    { id: 'podcast', label: 'Podcast', on: false, hashtags: ['ro:#podcastromania'], searches: [], accounts: [] }]);

  it('JSON stricat sau gol: nicio categorie', () => { expect(parseCategories('nu e json')).toEqual([]); expect(parseCategories('')).toEqual([]); });

  it('doar categoriile bifate dau surse, fiecare sursă legată de categoria ei', () => {
    const s = sourcesFor(parseCategories(raw));
    expect(s.accounts).toEqual(['inna']);
    expect(s.queries.map((q) => q.value)).toEqual(['muzicaromaneasca', 'piesa noua']);
    expect(s.categoryOf.get('hashtag:#muzicaromaneasca')).toBe('muzica');
    expect(s.categoryOf.get('cont:@inna')).toBe('artisti');
    expect(s.categoryOf.has('hashtag:#podcastromania')).toBe(false);
  });

  it('scanarea: categoria intră în structure, iar clipurile nerelevante (știri) nu se scriu', async () => {
    const ok = { id: 'm1', text: 'piesa noua #muzicaromaneasca', createTime: NOW - 5 * 3600, webVideoUrl: 'https://t/m1', playCount: 300_000, diggCount: 30_000,
      shareCount: 3000, commentCount: 500, collectCount: 2000, authorMeta: { name: 'artist', fans: 10_000 } };
    const stiri = { ...ok, id: 'n1', text: 'explozie #muzicaromaneasca', webVideoUrl: 'https://t/n1' };
    const written: TrendRow[] = []; let seenCats: string[] = [];
    const store: TrendStore = { async accounts() { return []; }, async setting(k) { return k === 'trend_categories' ? raw.replace('"@inna"', '') : ''; },
      async upsert(rows) { written.push(...rows); return { inserted: rows.length, updated: 0 }; } };
    await trendsScan({ store, now: () => NOW * 1000,
      apify: { token: 't', search: async (_t, q) => q.flatMap((x) => [fromApify(ok, x.region, sourceOf(x))!, fromApify(stiri, x.region, sourceOf(x))!]) },
      classify: async (v, cats) => { seenCats = cats ?? []; return { cost_usd: 0, classes: v.map((x) => ({ url: x.url, class: 'format' as const, recipe: '', hook_type: '', reuse: '', relevant: x.url !== 'https://t/n1' })) }; } })({ id: 'j', type: 'trends.scan', input: {} } as unknown as Job);
    const videos = written.filter((r) => r.structure.type === 'video');
    expect(videos.map((r) => r.source_url)).toEqual(['https://t/m1']);
    expect(videos[0].structure.category).toBe('muzica');
    expect(seenCats).toEqual(['Muzică', 'Artiști']);
  });
});
