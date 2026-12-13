// Ce are nevoie regizorul (brief.direct) de la Supabase: brief-ul cu distribuția (numele avatarelor), stilurile de editare bifate
// (edit_patterns), manualul de stil (edit_profiles: Selly, Nibiru, Beach, Please!), referințele urcate (briefs.refs, cu URL public)
// și salvarea JSON-ului de regie în media + briefs.direction_url. Implementarea reală e supabaseBriefStore; testele folosesc una în memorie.
import type { SupabaseClient } from '@supabase/supabase-js';
import { DIRECTION, MEDIA_BUCKET } from './constants.js';

/** Un rol din distribuție, cu numele avatarului rezolvat (referința de rol e doar internă, nu apare în clip). */
export interface CastMember { name: string; kind: string | null; role: string; role_reference: string; presence: string }
/** Un stil de editare bifat de om (rândul din edit_patterns, fără frecvențe). */
export interface EditStyle { id: string; family: string; label: string; description: string }
/** Profilul de editare al unei surse (edit_profiles): manualul de stil pe care regizorul îl dozează. */
export interface StyleProfile { source: string; label: string; handle: string; reels: number; profile: Record<string, unknown> }
/** Un material de referință urcat pe brief, cu URL-ul public din bucketul media. */
export interface BriefRef { name: string; note: string; type: string; url: string }
/** Un obiect de recuzită (tabela props), cu URL-ul public al pozei: referința exactă pentru cadre. */
export interface PropItem { name: string; description: string; aliases: string[]; url: string }
/** Brief-ul, așa cum îl primește regizorul. */
export interface BriefInput {
  id: string; subject: string; goal: 'song' | 'tickets' | 'other'; goal_note: string | null; ticket_url: string | null;
  language: string; format: string; cast: CastMember[];
  edit_styles: EditStyle[];        // stilurile bifate (gol = regizorul alege singur din manual)
  style_manual: StyleProfile[];    // profilurile tuturor surselor analizate
  refs: BriefRef[];                // materialele de referință (imagini, fișiere)
  props: PropItem[];               // recuzita aleasă; dacă omul n-a ales nimic, toată biblioteca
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
      const { data, error } = await db.from('briefs').select('id, subject, goal, goal_note, ticket_url, language, format, cast, edit_styles, refs, props').eq('id', id).single();
      if (error) throw new Error(`briefs ${id}: ${error.message}`);
      const cast = (data.cast ?? []) as { avatar_id: string; role?: string; role_reference?: string; presence?: string }[];
      const ids = cast.map((c) => c.avatar_id);
      const av = ids.length ? await db.from('avatars').select('id, name, kind').in('id', ids) : { data: [], error: null };
      if (av.error) throw new Error(`avatars: ${av.error.message}`);
      const byId = new Map((av.data ?? []).map((a) => [a.id as string, a as { name: string; kind: string | null }]));
      // stilurile bifate, în ordinea catalogului, și manualul de stil (toate profilurile)
      const ids2 = (data.edit_styles ?? []) as string[];
      const [st, pr] = await Promise.all([
        ids2.length ? db.from('edit_patterns').select('id, family, label, description').in('id', ids2).order('sort') : Promise.resolve({ data: [], error: null }),
        db.from('edit_profiles').select('source, label, handle, reels, profile').order('source'),
      ]);
      if (st.error) throw new Error(`edit_patterns: ${st.error.message}`);
      if (pr.error) throw new Error(`edit_profiles: ${pr.error.message}`);
      // referințele: calea din media devine URL public (bucketul media e public)
      const refs = ((data.refs ?? []) as { path: string; name?: string; note?: string; type?: string }[]).map((r) => ({
        name: r.name ?? r.path.split('/').pop() ?? 'referință', note: r.note ?? '', type: r.type ?? '',
        url: db.storage.from(MEDIA_BUCKET).getPublicUrl(r.path).data.publicUrl }));
      // recuzita: obiectele alese sau, fără alegere, toată biblioteca (docs/17-reteta-standard.md)
      const pids = (data.props ?? []) as string[];
      const pq = db.from('props').select('name, description, aliases, image_url').order('name');
      const pr2 = await (pids.length ? pq.in('id', pids) : pq);
      if (pr2.error) throw new Error(`props: ${pr2.error.message}`);
      const props = ((pr2.data ?? []) as { name: string; description: string | null; aliases: string[] | null; image_url: string }[]).map((p) => ({
        name: p.name, description: p.description ?? '', aliases: p.aliases ?? [], url: db.storage.from(MEDIA_BUCKET).getPublicUrl(p.image_url).data.publicUrl }));
      const { edit_styles: _e, refs: _r, props: _p, ...rest } = data as Record<string, unknown>;
      return { ...(rest as Omit<BriefInput, 'cast' | 'edit_styles' | 'style_manual' | 'refs' | 'props'>),
        cast: cast.map((c) => ({ name: byId.get(c.avatar_id)?.name ?? 'personaj', kind: byId.get(c.avatar_id)?.kind ?? null,
          role: c.role ?? '', role_reference: c.role_reference ?? '', presence: c.presence ?? 'occasional' })),
        edit_styles: (st.data ?? []) as EditStyle[], style_manual: (pr.data ?? []) as StyleProfile[], refs, props };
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
