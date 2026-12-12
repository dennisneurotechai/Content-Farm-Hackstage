// Teste pentru publish/: corpul postării pe platforme, textul, linkul cu UTM, cifrele și clientul Blotato (fetch fals).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { caption, postBody } from '../src/post.ts';
import { newCode, trackedUrl, withUtm } from '../src/link.ts';
import { matchPublished, sameUrl, toMetricsRow } from '../src/metrics.ts';
import { blotatoClient } from '../src/blotato.ts';
import { AI_CAPTION } from '../src/constants.ts';

test('postBody TikTok: toate câmpurile obligatorii, public, eticheta AI', () => {
  const b = postBody('tiktok', 'acc1', 'text', 'https://database.blotato.io/media/x.mp4');
  assert.deepEqual(b.post.target, { targetType: 'tiktok', privacyLevel: 'PUBLIC_TO_EVERYONE', disabledComments: false, disabledDuet: false,
    disabledStitch: false, isBrandedContent: false, isYourBrand: false, isAiGenerated: true });
  assert.deepEqual(b.post.content, { text: 'text', mediaUrls: ['https://database.blotato.io/media/x.mp4'], platform: 'tiktok' });
  assert.equal('scheduledTime' in b, false);
});

test('postBody Instagram: Reel cu eticheta AI', () => {
  assert.deepEqual(postBody('instagram', 'a', 't', 'u').post.target, { targetType: 'instagram', mediaType: 'reel', shareToFeed: true, isAiGenerated: true });
});

test('caption: textul creierului sau titlu + CTA, linkul, eticheta AI mereu la final', () => {
  assert.equal(caption({ title: 'Evadarea', ctaText: 'Bilete', link: 'https://l/x' }), `Evadarea\nBilete\n\nhttps://l/x\n\n${AI_CAPTION}`);
  assert.equal(caption({ custom: ' Text nou ', title: 'ignorat' }), `Text nou\n\n${AI_CAPTION}`);
  assert.equal(caption({}), AI_CAPTION);
});

test('linkul: cod valid pentru migrarea 3, UTM adăugate, parametrii vechi păstrați', () => {
  for (let i = 0; i < 50; i++) assert.match(newCode(), /^[a-z0-9]{6,16}$/);
  const u = new URL(withUtm('https://bilete.ro/festival?lang=ro', 'tiktok', 'A-abc'));
  assert.equal(u.searchParams.get('lang'), 'ro'); assert.equal(u.searchParams.get('utm_source'), 'tiktok');
  assert.equal(u.searchParams.get('utm_content'), 'A-abc');
  assert.equal(trackedUrl('https://p.supabase.co/', 'abc12345'), 'https://p.supabase.co/functions/v1/go/abc12345');
});

test('cifrele: views din viewsCount sau playsCount, texte → numere, sound_uses gol, clicurile noastre', () => {
  assert.deepEqual(toMetricsRow({ viewsCount: '1200', likesCount: '33', sharesCount: null }, 7), { views: 1200, likes: 33, shares: null, sound_uses: null, clicks: 7 });
  assert.equal(toMetricsRow({ playsCount: '50' }, 0).views, 50);
  assert.deepEqual(toMetricsRow(null, 2), { views: null, likes: null, shares: null, sound_uses: null, clicks: 2 });
});

test('sameUrl: ignoră schema, www, slash final și parametrii', () => {
  assert.ok(sameUrl('https://www.tiktok.com/@a/video/1/?x=1', 'http://tiktok.com/@a/video/1'));
  assert.ok(!sameUrl('https://tiktok.com/@a/video/1', 'https://tiktok.com/@a/video/2'));
  assert.ok(!sameUrl(null, 'x'));
});

test('matchPublished: după URL-ul clipului, altfel după cont și cea mai apropiată oră (10 min), fiecare o singură dată', () => {
  const ours = [
    { id: 'a', url: 'https://www.tiktok.com/@u/video/1', account: '66123', posted_at: '2026-12-12T10:00:00Z' },
    { id: 'b', url: 'https://www.tiktok.com/@u', account: '66123', posted_at: '2026-12-12T10:32:30Z' },
    { id: 'c', url: 'https://www.tiktok.com/@u', account: '66123', posted_at: '2026-12-12T12:00:00Z' },
  ];
  const theirs = [
    { id: '1', postUrl: 'https://tiktok.com/@u/video/1', postTime: '2026-12-12T10:00:05Z', accountId: '66123' },
    { id: '2', postUrl: 'https://www.tiktok.com/@u', postTime: '2026-12-12T10:32:11Z', accountId: '66123' },
    { id: '3', postUrl: 'https://www.tiktok.com/@u', postTime: '2026-12-12T10:33:00Z', accountId: '99999' },
  ];
  const m = matchPublished(ours, theirs);
  assert.equal(m.get('a')?.id, '1'); assert.equal(m.get('b')?.id, '2'); assert.equal(m.has('c'), false);
});

test('clientul Blotato: antetul cheii, corpul JSON, paginarea, eroarea HTTP cu mesaj', async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const pages = [{ items: [{ id: 'p1', state: { type: 'published', postUrl: 'u1', analytics: { latest: { metrics: { viewsCount: '5' } } } } },
    { id: 'p0', state: { type: 'failed' } }], cursor: 'c2' }, { items: [{ id: 'p2', state: { type: 'published', postUrl: 'u2', analytics: null } }], cursor: null }];
  const fake = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    if (url.endsWith('/media')) return new Response(JSON.stringify({ url: 'https://database.blotato.io/m.mp4' }), { status: 201 });
    if (url.includes('/posts?')) return new Response(JSON.stringify(pages.shift()));
    return new Response('{"message":"bad"}', { status: 400 });
  }) as typeof fetch;
  const b = blotatoClient('KEY=', fake);
  assert.equal(await b.uploadMedia('https://pub/x.mp4'), 'https://database.blotato.io/m.mp4');
  assert.equal((calls[0].init.headers as Record<string, string>)['blotato-api-key'], 'KEY=');
  assert.deepEqual(JSON.parse(calls[0].init.body as string), { url: 'https://pub/x.mp4' });
  const pub = await b.published('2026-12-12T00:00:00Z', ['tiktok', 'instagram']);
  assert.deepEqual(pub.map((p) => [p.id, p.postUrl, p.metrics?.viewsCount ?? null]), [['p1', 'u1', '5'], ['p2', 'u2', null]]);
  assert.equal(pub[0].accountId, null);
  assert.match(calls[1].url, /status=published&platform=tiktok&platform=instagram/);
  assert.match(calls[2].url, /cursor=c2/);
  await assert.rejects(b.status('x'), /HTTP 400 .*bad/);
});
