// Transformă cifrele Blotato (texte, nume per platformă) în rândul nostru din public.metrics.
// Funcție pură, folosită de handlerul metrics.collect.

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
