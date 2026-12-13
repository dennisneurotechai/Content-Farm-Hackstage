// Ce are nevoie regizorul (brief.direct) de la Supabase: brief-ul cu distribuția (numele avatarelor) și salvarea JSON-ului
// de regie în media + briefs.direction_url. Implementarea reală e supabaseBriefStore; testele folosesc una în memorie.
import type { SupabaseClient } from '@supabase/supabase-js';
import { DIRECTION, MEDIA_BUCKET } from './constants.js';

/** Un rol din distribuție, cu numele avatarului rezolvat (referința de rol e doar internă, nu apare în clip). */
export interface CastMember { name: string; kind: string | null; role: string; role_reference: string; presence: string }
/** Brief-ul, așa cum îl primește regizorul. */
export interface BriefInput {
  id: string; subject: string; goal: 'song' | 'tickets' | 'other'; goal_note: string | null; ticket_url: string | null;
  language: string; format: string; cast: CastMember[];
}

export interface BriefStore {
  getBrief(id: string): Promise<BriefInput>;
  /** Urcă JSON-ul în media și scrie calea în briefs.direction_url; întoarce calea. */
  saveDirection(briefId: string, json: unknown): Promise<string>;
}

/** Calea JSON-ului regizorului pentru un brief: briefs/<id>/regie.json. */
export const directionPath = (briefId: string) => `${DIRECTION.dir}/${briefId}/${DIRECTION.file}`;

/** Implementarea pe Supabase, cu clientul service_role al workerului. */
export function supabaseBriefStore(db: SupabaseClient): BriefStore {
  return {
    async getBrief(id) {
      const { data, error } = await db.from('briefs').select('id, subject, goal, goal_note, ticket_url, language, format, cast').eq('id', id).single();
      if (error) throw new Error(`briefs ${id}: ${error.message}`);
      const cast = (data.cast ?? []) as { avatar_id: string; role?: string; role_reference?: string; presence?: string }[];
      const ids = cast.map((c) => c.avatar_id);
      const av = ids.length ? await db.from('avatars').select('id, name, kind').in('id', ids) : { data: [], error: null };
      if (av.error) throw new Error(`avatars: ${av.error.message}`);
      const byId = new Map((av.data ?? []).map((a) => [a.id as string, a as { name: string; kind: string | null }]));
      return { ...(data as Omit<BriefInput, 'cast'>), cast: cast.map((c) => ({ name: byId.get(c.avatar_id)?.name ?? 'personaj', kind: byId.get(c.avatar_id)?.kind ?? null,
        role: c.role ?? '', role_reference: c.role_reference ?? '', presence: c.presence ?? 'occasional' })) };
    },
    async saveDirection(briefId, json) {
      const path = directionPath(briefId);
      const up = await db.storage.from(MEDIA_BUCKET).upload(path, Buffer.from(JSON.stringify(json, null, 2)), { upsert: true, contentType: DIRECTION.contentType });
      if (up.error) throw new Error(`urcare media/${path}: ${up.error.message}`);
      const { error } = await db.from('briefs').update({ direction_url: path }).eq('id', briefId);
      if (error) throw new Error(`briefs update: ${error.message}`);
      return path;
    },
  };
}
