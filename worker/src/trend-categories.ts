// Categoriile radarului viral (Cristian, 12 dec 23:45): definiția unică e settings.trend_categories (JSON), bifată din pagina Trenduri.
// Fiecare categorie are sursele ei (hashtag-uri, căutări, conturi). Radarul (handlers/trends-scan.ts) caută doar în categoriile bifate
// și scrie categoria în structure.category; clipurile care nu țin de categorii le scoate clasificarea Claude (trend-claude.ts).
import { parseQueries, sourceOf, type Query } from './apify.js';

/** O categorie: id stabil (structure.category), eticheta din interfață, bifată sau nu, și sursele ei. */
export interface TrendCategory { id: string; label: string; on: boolean; hashtags: string[]; searches: string[]; accounts: string[] }

/** Categoriile din setare; un JSON stricat sau gol înseamnă „fără categorii” (radarul cade pe setările vechi). */
export function parseCategories(raw: string): TrendCategory[] {
  try {
    const v = JSON.parse(raw || '[]');
    return Array.isArray(v) ? v.filter((c) => c && typeof c.id === 'string').map((c) => ({
      id: c.id, label: String(c.label ?? c.id), on: c.on !== false,
      hashtags: Array.isArray(c.hashtags) ? c.hashtags.map(String) : [], searches: Array.isArray(c.searches) ? c.searches.map(String) : [],
      accounts: Array.isArray(c.accounts) ? c.accounts.map((a: unknown) => String(a).replace(/^@/, '')) : [] })) : [];
  } catch { return []; }
}

/** Sursele categoriilor bifate: conturile, căutările și harta sursă → categorie (o sursă în două categorii: prima câștigă). */
export function sourcesFor(cats: TrendCategory[]): { accounts: string[]; queries: Query[]; categoryOf: Map<string, string> } {
  const accounts: string[] = [], queries: Query[] = [], categoryOf = new Map<string, string>();
  for (const c of cats.filter((x) => x.on)) {
    for (const a of c.accounts) if (!categoryOf.has(`cont:@${a}`)) { accounts.push(a); categoryOf.set(`cont:@${a}`, c.id); }
    for (const q of parseQueries(c.hashtags.join(','), c.searches.join(','))) {
      const s = sourceOf(q);
      if (!categoryOf.has(s)) { queries.push(q); categoryOf.set(s, c.id); }
    }
  }
  return { accounts, queries, categoryOf };
}
