// Transformă cifrele Blotato (texte, nume per platformă) în rândul nostru din public.metrics.
// Funcții pure, folosite de handlerul metrics.collect.
import { MATCH_WINDOW_MS } from './constants.ts';

/** Număr din textul Blotato; null dacă lipsește sau nu e număr. */
const num = (v: string | null | undefined): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n) : null;
};

/**
 * views: viewsCount, altfel playsCount (Reels raportează redări); sound_uses nu există în API → null.
 * clicks vine din linkul nostru urmărit (post_clicks), nu din Blotato.
 */
export function toMetricsRow(m: Record<string, string | null> | null, clicks: number) {
  return {
    views: num(m?.viewsCount) ?? num(m?.playsCount),
    likes: num(m?.likesCount),
    shares: num(m?.sharesCount),
    sound_uses: null as number | null,
    clicks,
  };
}

/** URL-uri comparabile: fără schemă, www, slash final și parametri (Blotato și noi le putem scrie diferit). */
export const sameUrl = (a?: string | null, b?: string | null) => {
  const n = (u?: string | null) => (u ?? '').toLowerCase().replace(/^https?:\/\/(www\.)?/, '').split('?')[0].replace(/\/+$/, '');
  return !!a && !!b && n(a) === n(b);
};

/** URL-ul duce la clip, nu doar la profil (TikTok /video/, Instagram /reel/ sau /p/). */
const isItemUrl = (u?: string | null) => !!u && /\/(video|reel|reels|p)\//.test(u);

export interface OurPost { id: string; url: string | null; account: string | null; posted_at: string | null }
export interface TheirPost { id: string; postUrl: string | null; postTime: string | null; accountId: string | null }

/**
 * Leagă fiecare postare a noastră de cea publicată în Blotato: întâi după URL-ul clipului,
 * apoi (URL doar de profil, ex. postări private) după cont și cea mai apropiată oră, în MATCH_WINDOW_MS.
 * O postare Blotato se folosește o singură dată.
 */
export function matchPublished<T extends TheirPost>(ours: OurPost[], theirs: T[]): Map<string, T> {
  const out = new Map<string, T>(), used = new Set<string>();
  for (const p of ours) {
    const it = isItemUrl(p.url) ? theirs.find((t) => !used.has(t.id) && sameUrl(t.postUrl, p.url)) : undefined;
    if (it) { out.set(p.id, it); used.add(it.id); }
  }
  for (const p of ours) {
    if (out.has(p.id) || !p.posted_at) continue;
    const at = Date.parse(p.posted_at);
    let best: T | undefined, bestD = Infinity;
    for (const t of theirs) {
      if (used.has(t.id) || !t.postTime || (p.account && t.accountId && t.accountId !== p.account)) continue;
      const dist = Math.abs(Date.parse(t.postTime) - at);
      if (dist <= MATCH_WINDOW_MS && dist < bestD) { best = t; bestD = dist; }
    }
    if (best) { out.set(p.id, best); used.add(best.id); }
  }
  return out;
}
