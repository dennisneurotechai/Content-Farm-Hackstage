// Ce scrie clip.extract (K1) în Supabase: un script nou pe moment (storyboard-ul cu sursa, titlul, hook-ul, textul postării),
// cadrul tăiat în assets (kind 'video', shot 1) și joburile montage.render ale variantelor. Folosit de handlers/clip-extract.ts.
import type { SupabaseClient } from '@supabase/supabase-js';

export interface ClipStore {
  createScript(storyboard: Record<string, unknown>): Promise<string>;
  insertAsset(row: { script_id: string; shot_index: number | null; kind: string; url: string; meta: Record<string, unknown> }): Promise<void>;
  enqueue(type: string, scriptId: string, input: Record<string, unknown>): Promise<string>;
}

export function supabaseClipStore(db: SupabaseClient): ClipStore {
  return {
    async createScript(storyboard) {
      const { data, error } = await db.from('scripts').insert({ storyboard, status: 'approved' }).select('id').single();   // momentul e ales: nu mai trece prin aprobarea storyboard-ului
      if (error) throw new Error(`scripts insert: ${error.message}`);
      return data.id as string;
    },
    async insertAsset(row) {
      const { error } = await db.from('assets').insert(row);
      if (error) throw new Error(`assets insert: ${error.message}`);
    },
    async enqueue(type, scriptId, input) {
      const { data, error } = await db.from('jobs').insert({ type, script_id: scriptId, input, provider: 'lab' }).select('id').single();
      if (error) throw new Error(`jobs insert: ${error.message}`);
      return data.id as string;
    },
  };
}
