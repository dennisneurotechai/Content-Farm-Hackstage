// Radarul viral pe tot TikTok-ul (docs/14-editing-clipping.md, secțiunea 2): actorul Apify clockworks/tiktok-scraper pe
// hashtag-uri și căutări (RO și internațional), ultimele TRENDS.apifyDays zile, doar metadate. Rezultatele devin TikTokEntry,
// ca să treacă prin același scor ca profilurile (trends.ts). Tokenul: APIFY_TOKEN în worker/.env. Folosit de handlers/trends-scan.ts.
import { TRENDS } from './constants.js';
import type { TikTokEntry } from './trends.js';

/** Un rezultat al actorului (câmpurile folosite). */
interface ApifyItem {
  id?: string; text?: string; createTime?: number; webVideoUrl?: string; playCount?: number; diggCount?: number; shareCount?: number;
  commentCount?: number; collectCount?: number; authorMeta?: { name?: string; fans?: number }; videoMeta?: { duration?: number; coverUrl?: string; originalCoverUrl?: string };
  musicMeta?: { musicName?: string; musicAuthor?: string; musicOriginal?: boolean };
}

/** Rezultatul actorului transformat în TikTokEntry (sunetul original rămâne „original sound”, deci nu devine sunet de trend). */
export function fromApify(it: ApifyItem, region: string, source: string): TikTokEntry | null {
  if (!it.id || !it.createTime) return null;
  return { id: it.id, url: it.webVideoUrl, uploader: it.authorMeta?.name, description: it.text ?? '', timestamp: it.createTime,
    track: it.musicMeta?.musicOriginal ? 'original sound' : it.musicMeta?.musicName, artists: it.musicMeta?.musicAuthor ? [it.musicMeta.musicAuthor] : undefined,
    duration: it.videoMeta?.duration, view_count: it.playCount, like_count: it.diggCount, comment_count: it.commentCount,
    repost_count: it.shareCount, save_count: it.collectCount, followers: it.authorMeta?.fans, region, source,
    cover: it.videoMeta?.coverUrl ?? it.videoMeta?.originalCoverUrl };
}

/** O căutare: hashtag (#x) sau text; region: RO / INT. */
export interface Query { kind: 'hashtag' | 'search'; value: string; region: string }

/** Eticheta sursei unei căutări, scrisă în structure.source (și cheia după care radarul leagă clipul de categoria lui). */
export const sourceOf = (q: Pick<Query, 'kind' | 'value'>) => (q.kind === 'hashtag' ? `hashtag:#${q.value}` : `căutare:„${q.value}”`);

/** Rulează actorul pe toate căutările odată (run-sync) și întoarce clipurile, fiecare legat de căutarea lui. */
export async function apifySearch(token: string, queries: Query[]): Promise<TikTokEntry[]> {
  const out: TikTokEntry[] = [];
  for (const q of queries) {                                             // câte o rulare pe căutare: știm de unde vine fiecare clip
    const body = { ...(q.kind === 'hashtag' ? { hashtags: [q.value] } : { searchQueries: [q.value] }), resultsPerPage: TRENDS.apifyPerQuery,
      oldestPostDateUnified: `${TRENDS.apifyDays} days`, shouldDownloadVideos: false, shouldDownloadCovers: false, shouldDownloadSubtitles: false };
    const r = await fetch(`https://api.apify.com/v2/acts/${TRENDS.apifyActor}/run-sync-get-dataset-items?timeout=${TRENDS.apifyTimeoutS}`,
      { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error(`Apify ${q.kind} ${q.value}: HTTP ${r.status} ${(await r.text()).slice(0, 200)}`);
    const source = sourceOf(q);
    for (const it of (await r.json()) as ApifyItem[]) { const e = fromApify(it, q.region, source); if (e) out.push(e); }
  }
  return out;
}

/** Căutările din settings: „ro:#hashtag” / „int:#hashtag” sau „ro:text” (fără prefix = RO), virgulă între ele. */
export function parseQueries(hashtags: string, searches: string): Query[] {
  const one = (raw: string, kind: Query['kind']): Query | null => {
    const m = raw.trim().match(/^(ro|int):(.*)$/i);
    const value = (m ? m[2] : raw).trim().replace(/^#/, '');
    return value ? { kind, value, region: m ? m[1].toUpperCase() : 'RO' } : null;
  };
  return [...hashtags.split(','), ...searches.split(',').map((s) => `\u0000${s}`)]
    .map((x) => (x.startsWith('\u0000') ? one(x.slice(1), 'search') : one(x, 'hashtag'))).filter((q): q is Query => !!q);
}
