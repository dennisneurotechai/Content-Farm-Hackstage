// Handlerul jobului trends.scan (radarul viral): input { accounts? } (fără el: settings.trend_accounts); plus, cu APIFY_TOKEN,
// hashtag-urile și căutările din settings.trend_hashtags / trend_searches (RO și internațional), iar cu cheia Anthropic clasificarea
// personaj / format / trend a primelor clipuri (costul Claude intră în jobs.cost_usd). Pentru fiecare cont
// citește clipurile recente cu yt-dlp (doar metadate, fără descărcări), calculează potențialul de trend (trends.ts), scrie în trends
// primele TRENDS.top clipuri și sunetele folosite de cel puțin două conturi. Un cont care nu merge nu oprește scanarea (intră în notes).
// Cost zero (nicio plată). Cine îl cere: pagina Trenduri (buton „Scanează”) sau oricine scrie în jobs.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { TREND_CLAUDE, TRENDS } from '../constants.js';
import { coverOf, risingSounds, scoreAccount, soundRow, trendRow, type ScoredVideo, type TikTokEntry } from '../trends.js';
import type { TrendStore } from '../trend-store.js';
import { apifySearch, parseQueries } from '../apify.js';
import type { TrendClass, TrendClassifier } from '../trend-claude.js';
import { parseCategories, sourcesFor } from '../trend-categories.js';
import type { Handler } from '../types.js';

const run = promisify(execFile);
const YTDLP = fileURLToPath(new URL(`../../${TRENDS.ytDlp}`, import.meta.url));   // yt-dlp din montage/.venv

/** Clipurile recente ale unui cont, doar metadate. */
export async function listAccount(account: string): Promise<TikTokEntry[]> {
  const { stdout } = await run(YTDLP, ['--js-runtimes', `node:${process.execPath}`, '--flat-playlist', '--playlist-end', String(TRENDS.perAccount), '-J',
    '--', `https://www.tiktok.com/@${account}`], { timeout: TRENDS.timeoutMs, maxBuffer: 64 * 1024 * 1024 });
  return ((JSON.parse(stdout) as { entries?: TikTokEntry[] }).entries ?? []);
}

/** Coperta unui singur clip TikTok, cu yt-dlp (doar metadate); null dacă nu se poate citi. */
export async function coverForUrl(url: string): Promise<string | null> {
  try {
    const { stdout } = await run(YTDLP, ['--js-runtimes', `node:${process.execPath}`, '-J', '--skip-download', '--', url], { timeout: TRENDS.coverTimeoutMs, maxBuffer: 16 * 1024 * 1024 });
    return coverOf(JSON.parse(stdout) as TikTokEntry);
  } catch { return null; }
}

export interface TrendScanDeps {
  store: TrendStore; list?: (a: string) => Promise<TikTokEntry[]>; now?: () => number;
  cover?: (url: string) => Promise<string | null>;                       // testele dau coperta; implicit yt-dlp
  apify?: { token: string; search?: typeof apifySearch };                // hashtag-uri și căutări pe tot TikTok-ul
  classify?: TrendClassifier;                                            // personaj / format / trend pe primele clipuri
}

export function trendsScan(d: TrendScanDeps): Handler {
  const list = d.list ?? listAccount, now = d.now ?? (() => Date.now());
  return async (job) => {
    // Sursele: categoriile bifate din settings.trend_categories; fără ele, cheile vechi (conturi, hashtag-uri, căutări)
    const cats = parseCategories(await d.store.setting(TRENDS.categoriesKey));
    const bySource = cats.length ? sourcesFor(cats) : null;
    const labels = cats.filter((c) => c.on).map((c) => c.label);
    const accounts = (Array.isArray(job.input.accounts) ? (job.input.accounts as string[]) : bySource ? bySource.accounts : await d.store.accounts()).map((a) => a.replace(/^@/, ''));
    const queries = !d.apify ? [] : bySource ? bySource.queries : parseQueries(await d.store.setting(TRENDS.hashtagsKey), await d.store.setting(TRENDS.searchesKey));
    if (!accounts.length && !queries.length) throw new Error(`trends.scan: nicio sursă (settings.${TRENDS.settingsKey}, ${TRENDS.hashtagsKey}, ${TRENDS.searchesKey})`);
    const nowS = Math.floor(now() / 1000), scannedAt = new Date(now()).toISOString();
    const videos: ScoredVideo[] = [], notes: string[] = [], perSource: Record<string, number> = {};
    let cost = 0;
    for (const a of accounts) {
      try { const v = scoreAccount(await list(a), nowS); perSource[`@${a}`] = v.length; videos.push(...v); }
      catch (e) { notes.push(`@${a}: ${(e instanceof Error ? e.message : String(e)).split('\n').find((l) => l.includes('ERROR')) ?? 'nu s-a putut citi'}`); }
    }
    if (d.apify && queries.length) {
      try {
        const found = await (d.apify.search ?? apifySearch)(d.apify.token, queries);
        // același clip din două căutări: o dată; conturile sub TRENDS.minFollowers nu sunt un semnal pentru agenție
        const byId = new Map(found.filter((e) => (e.followers ?? 0) >= TRENDS.minFollowers).map((e) => [e.id, e]));
        const v = scoreAccount([...byId.values()], nowS, (e) => Math.max(e.followers ?? 0, TRENDS.followersFloor));   // reperul: urmăritorii autorului, cu prag minim
        for (const x of v) perSource[x.source ?? '?'] = (perSource[x.source ?? '?'] ?? 0) + 1;
        const seen = new Set(videos.map((x) => x.id));
        videos.push(...v.filter((x) => !seen.has(x.id)));
      } catch (e) { notes.push(`Apify: ${e instanceof Error ? e.message : String(e)}`); }
    }
    if (!videos.length) throw new Error(`trends.scan: niciun clip citit; ${notes.join('; ')}`);
    const ranked = videos.sort((a, b) => b.score - a.score);
    const classes = new Map<string, TrendClass>();
    if (d.classify) {
      try { const c = await d.classify(ranked.slice(0, TREND_CLAUDE.classifyTop), labels); cost += c.cost_usd; for (const x of c.classes) classes.set(x.url, x); }
      catch (e) { notes.push(`clasificare: ${e instanceof Error ? e.message : String(e)}`); }
    }
    // Clipurile marcate nerelevante de Claude (știri, tutoriale...) nu intră; cele neclasificate rămân
    const dropped = ranked.filter((v) => classes.get(v.url)?.relevant === false);
    const top = ranked.filter((v) => classes.get(v.url)?.relevant !== false).slice(0, TRENDS.top);
    const sounds = risingSounds(videos);
    const rows = top.map((v) => {
      const row = trendRow(v, scannedAt), c = classes.get(v.url);
      if (c) Object.assign(row.structure, { class: c.class, recipe: c.recipe, hook_type: c.hook_type, reuse: c.reuse });
      const cat = bySource?.categoryOf.get(v.source ?? `cont:@${v.account}`);
      if (cat) (row.structure as Record<string, unknown>).category = cat;                              // filtrul pe categorii din pagina Trenduri
      return row;
    });
    const w = await d.store.upsert([...rows, ...sounds.map((s) => soundRow(s, scannedAt))]);
    // copertele lipsă din scanările vechi: din clipurile citite acum, altfel cu yt-dlp pe clip (anteprimele din Trenduri)
    let covers = 0;
    if (d.store.missingCovers && d.store.setCover) {
      const known = new Map(videos.filter((v) => v.cover).map((v) => [v.url, v.cover!]));
      for (const r of await d.store.missingCovers(TRENDS.coverBackfill)) {
        const c = known.get(r.source_url) ?? await (d.cover ?? coverForUrl)(r.source_url);
        if (c) { await d.store.setCover(r.id, r.structure, c); covers++; }
      }
    }
    return { output: { sources: perSource, videos: videos.length, classified: classes.size, dropped: dropped.length, categories: labels,
      top: top.map((v) => ({ url: v.url, score: v.score, potential: v.potential, class: classes.get(v.url)?.class ?? null })),
      sounds: sounds.map((s) => s.sound), ...w, covers_filled: covers, notes }, costUsd: cost };
  };
}
