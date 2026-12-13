// Postările publicate, pe clip: din ce rețele a ieșit deja fiecare clip (tabela posts, status = published).
// Folosit de Clipuri și de pagina emisiunii, pentru insigna „Publicat” de pe carduri (MomentCard). Doar citește.
import { supabase } from './supabase'

/** Rețelele pe care e publicat fiecare clip: clip_id → ['instagram', 'tiktok'] (ordinea fixă a rețelelor). */
export type Published = Record<string, string[]>

// Ordinea în care apar rețelele pe insignă
const ORDER = ['instagram', 'tiktok']
// Câte postări citim cel mult (tabela e mică; un clip are câte o postare pe rețea)
const LIMIT = 2000

/** Citește postările publicate și le grupează pe clip. Fără Supabase sau cu eroare: obiect gol (nicio insignă). */
export async function loadPublished(): Promise<Published> {
  if (!supabase) return {}
  const { data, error } = await supabase.from('posts').select('clip_id, platform').eq('status', 'published').limit(LIMIT)
  if (error || !data) return {}
  const out: Published = {}
  for (const r of data as { clip_id: string; platform: string }[]) (out[r.clip_id] ??= []).includes(r.platform) || out[r.clip_id].push(r.platform)
  for (const k in out) out[k].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b))
  return out
}

/** Rețelele pe care a ieșit oricare dintre clipurile date (variantele unui moment), fără dubluri. */
export const platformsOf = (ids: string[], pub: Published | undefined): string[] =>
  pub ? ORDER.filter((p) => ids.some((id) => pub[id]?.includes(p))) : []
