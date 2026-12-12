// Ce citește și scrie trends.scan: lista de conturi urmărite (settings.trend_accounts, virgulă între ele) și rândurile din trends,
// actualizate pe loc (clipurile după source_url, sunetele după nume), ca o scanare nouă să nu dubleze și să nu rupă scripts.trend_id.
import type { SupabaseClient } from '@supabase/supabase-js';
import { TRENDS } from './constants.js';

export interface TrendRow { name: string; hook: string | null; sound_cue: string | null; source_url: string | null; structure: Record<string, unknown> }
export interface TrendStore {
  accounts(): Promise<string[]>; setting(key: string): Promise<string>; upsert(rows: TrendRow[]): Promise<{ inserted: number; updated: number }>;
  /** Clipurile din trends fără copertă (din scanările de dinainte de structure.cover), cel mult limit. */
  missingCovers?(limit: number): Promise<{ id: string; source_url: string; structure: Record<string, unknown> }[]>;
  /** Pune coperta în structure.cover, păstrând restul structurii. */
  setCover?(id: string, structure: Record<string, unknown>, cover: string): Promise<void>;
}

export function supabaseTrendStore(db: SupabaseClient): TrendStore {
  return {
    async accounts() {
      const { data, error } = await db.from('settings').select('value').eq('key', TRENDS.settingsKey).maybeSingle();
      if (error) throw new Error(`settings: ${error.message}`);
      return String(data?.value ?? '').split(',').map((s) => s.trim().replace(/^@/, '')).filter(Boolean);
    },
    async setting(key) {
      const { data, error } = await db.from('settings').select('value').eq('key', key).maybeSingle();
      if (error) throw new Error(`settings: ${error.message}`);
      return String(data?.value ?? '');
    },
    async upsert(rows) {
      let inserted = 0, updated = 0;
      for (const row of rows) {
        const type = row.structure.type as string;
        const q = db.from('trends').select('id').eq('structure->>type', type);
        const { data, error } = await (type === 'sound' ? q.eq('name', row.name) : q.eq('source_url', row.source_url ?? '')).limit(1);
        if (error) throw new Error(`trends: ${error.message}`);
        const res = data?.length ? await db.from('trends').update(row).eq('id', data[0].id) : await db.from('trends').insert(row);
        if (res.error) throw new Error(`trends scriere: ${res.error.message}`);
        if (data?.length) updated++; else inserted++;
      }
      return { inserted, updated };
    },
    async missingCovers(limit) {
      const { data, error } = await db.from('trends').select('id, source_url, structure').eq('structure->>type', 'video')
        .is('structure->>cover', null).not('source_url', 'is', null).limit(limit);
      if (error) throw new Error(`trends coperte: ${error.message}`);
      return (data ?? []) as { id: string; source_url: string; structure: Record<string, unknown> }[];
    },
    async setCover(id, structure, cover) {
      const { error } = await db.from('trends').update({ structure: { ...structure, cover } }).eq('id', id);
      if (error) throw new Error(`trends copertă: ${error.message}`);
    },
  };
}
