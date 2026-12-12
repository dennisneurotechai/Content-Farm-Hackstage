// Tot ce are nevoie edit.apply de la Supabase: rândul din edits, clipul de pornire, variantele scriptului.
// Implementarea reală e supabaseEditStore; testele folosesc una în memorie.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Timeline } from '../../montage/src/timeline.ts';

export interface EditRow { id: string; clip_id: string; prompt: string; status: string }
export interface EditStore {
  getEdit(id: string): Promise<EditRow>;
  updateEdit(id: string, fields: Partial<{ status: string; overrides: unknown; note: string; error: string | null; result_clip_id: string }>): Promise<void>;
  /** Clipul de la care pornește editarea: scriptul, varianta, timeline-ul (cu overrides-urile lui). */
  getClip(clipId: string): Promise<{ script_id: string; variant: string; timeline: Timeline | null }>;
  /** Literele variantelor existente ale scriptului. */
  listVariants(scriptId: string): Promise<string[]>;
}

export function supabaseEditStore(db: SupabaseClient): EditStore {
  return {
    async getEdit(id) {
      const { data, error } = await db.from('edits').select('id, clip_id, prompt, status').eq('id', id).single();
      if (error) throw new Error(`edits ${id}: ${error.message}`);
      return data as EditRow;
    },
    async updateEdit(id, f) {
      const { error } = await db.from('edits').update(f).eq('id', id);
      if (error) throw new Error(`edits update: ${error.message}`);
    },
    async getClip(clipId) {
      const { data, error } = await db.from('clips').select('script_id, variant, timeline').eq('id', clipId).single();
      if (error) throw new Error(`clips ${clipId}: ${error.message}`);
      return data as { script_id: string; variant: string; timeline: Timeline | null };
    },
    async listVariants(scriptId) {
      const { data, error } = await db.from('clips').select('variant').eq('script_id', scriptId);
      if (error) throw new Error(`clips: ${error.message}`);
      return (data ?? []).map((r) => r.variant as string);
    },
  };
}
