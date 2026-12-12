// Clientul HTTP pentru Blotato (M3): conturi, urcarea video-ului, postarea, starea ei, postările publicate cu cifre.
// Fără dependențe: primește fetch (în teste, unul fals). Cheia vine din worker/.env (BLOTATO_API_KEY).
import { BLOTATO, type Platform } from './constants.ts';

export interface BlotatoAccount { id: string; platform: string; username?: string; fullname?: string }
export interface PostStatus { postSubmissionId: string; status: 'in-progress' | 'failed' | 'published' | 'scheduled'; publicUrl?: string; errorMessage?: string }
export interface PublishedItem { id: string; postUrl: string | null; postTime: string | null; accountId: string | null; metrics: Record<string, string | null> | null }

type Fetch = typeof fetch;

export function blotatoClient(apiKey: string, fetchImpl: Fetch = fetch) {
  /** Un apel la API; aruncă cu codul HTTP și mesajul Blotato la orice răspuns non-2xx. */
  async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const r = await fetchImpl(`${BLOTATO.baseUrl}${path}`, {
      method,
      headers: { [BLOTATO.keyHeader]: apiKey, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await r.text();
    if (!r.ok) throw new Error(`Blotato ${method} ${path}: HTTP ${r.status} ${text.slice(0, 300)}`);
    return (text ? JSON.parse(text) : {}) as T;
  }
  return {
    /** Conturile conectate în Blotato, filtrate pe platformă. */
    async accounts(platform: Platform): Promise<BlotatoAccount[]> {
      return (await call<{ items: BlotatoAccount[] }>('GET', `/users/me/accounts?platform=${platform}`)).items;
    },
    /** Blotato descarcă video-ul de la URL-ul nostru public și dă URL-ul lui (postările acceptă doar media Blotato). */
    async uploadMedia(publicUrl: string): Promise<string> {
      return (await call<{ url: string }>('POST', '/media', { url: publicUrl })).url;
    },
    /** Trimite postarea; publicarea e asincronă, starea se ia cu status(). */
    async createPost(body: unknown): Promise<string> {
      return (await call<{ postSubmissionId: string }>('POST', '/posts', body)).postSubmissionId;
    },
    async status(postSubmissionId: string): Promise<PostStatus> {
      return call<PostStatus>('GET', `/posts/${encodeURIComponent(postSubmissionId)}`);
    },
    /** Postările publicate de la `since`, cu cele mai noi cifre (state.analytics.latest.metrics), toate paginile. */
    async published(since: string, platforms: readonly Platform[]): Promise<PublishedItem[]> {
      const out: PublishedItem[] = [];
      let cursor: string | undefined;
      do {
        const q = new URLSearchParams({ since, limit: '250', status: 'published' });
        for (const p of platforms) q.append('platform', p);
        if (cursor) q.set('cursor', cursor);
        const page = await call<{ items: { id: string; postTime?: string; account?: { id: string } | null; state: { type: string; postUrl?: string | null; analytics?: { latest?: { metrics?: Record<string, string | null> } } | null } }[]; cursor?: string | null }>('GET', `/posts?${q}`);
        for (const it of page.items) {
          if (it.state?.type !== 'published') continue;
          out.push({ id: it.id, postUrl: it.state.postUrl ?? null, postTime: it.postTime ?? null, accountId: it.account?.id ?? null,
            metrics: it.state.analytics?.latest?.metrics ?? null });
        }
        cursor = page.cursor ?? undefined;
      } while (cursor);
      return out;
    },
  };
}
export type Blotato = ReturnType<typeof blotatoClient>;
