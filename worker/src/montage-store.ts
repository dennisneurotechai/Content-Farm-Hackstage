// Tot ce are nevoie montajul de la Supabase, ascuns în spatele interfeței MontageStore:
// storyboard-ul, assets-urile scriptului (citite și, pentru efectele sonore, scrise), descărcarea și urcarea fișierelor, rândul din clips.
// Implementarea reală e supabaseMontageStore; testele folosesc una pe fișiere locale.
import { writeFile, readFile } from 'node:fs/promises';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Storyboard, Timeline } from '../../montage/src/timeline.ts';
import { MEDIA_BUCKET } from './constants.js';

/** Un rând din public.assets (doar câmpurile folosite de montaj). */
export interface AssetRow { id: string; kind: string; shot_index: number | null; url: string; created_at: string }

export interface MontageStore {
  getStoryboard(scriptId: string): Promise<Storyboard>;
  listAssets(scriptId: string): Promise<AssetRow[]>;
  /** Un asset nou al scriptului (efectele sonore generate, M3c). */
  insertAsset(row: { script_id: string; shot_index: number | null; kind: string; url: string; meta: Record<string, unknown> }): Promise<void>;
  download(src: string, dest: string): Promise<void>;
  /** URL-ul public al unui fișier din media (exportul Premiere cu linkuri); lipsă = exportul pune fișierele în arhivă. */
  publicUrl?(src: string): string;                // src: cale din media sau URL
  upload(path: string, file: string, contentType: string): Promise<void>;
  /** Clipul (script_id, variant): îl găsește sau îl creează; întoarce id-ul. */
  findOrCreateClip(scriptId: string, variant: string): Promise<string>;
  /** ai_label: false la clipping (filmare reală, doar editată, CC4); true la clipurile generate. */
  updateClip(clipId: string, fields: { video_url: string; timeline: Timeline; ai_label?: boolean }): Promise<void>;
  /** Clipul cu timeline-ul lui (montage.export_xml). */
  getClip(clipId: string): Promise<{ id: string; variant: string; timeline: Timeline | null }>;
}

/** Calea din bucket: acceptă „media/x”, „/x” sau „x”. */
export const bucketPath = (src: string) => src.replace(/^\/+/, '').replace(new RegExp(`^${MEDIA_BUCKET}/`), '');

/** Implementarea pe Supabase, cu clientul service_role al workerului. */
export function supabaseMontageStore(db: SupabaseClient): MontageStore {
  const bucket = () => db.storage.from(MEDIA_BUCKET);
  return {
    async getStoryboard(scriptId) {
      const { data, error } = await db.from('scripts').select('storyboard').eq('id', scriptId).single();
      if (error) throw new Error(`scripts ${scriptId}: ${error.message}`);
      return data.storyboard as Storyboard;
    },
    async listAssets(scriptId) {
      const { data, error } = await db.from('assets').select('id, kind, shot_index, url, created_at').eq('script_id', scriptId);
      if (error) throw new Error(`assets: ${error.message}`);
      return data as AssetRow[];
    },
    async insertAsset(row) {
      const { error } = await db.from('assets').insert(row);
      if (error) throw new Error(`assets insert: ${error.message}`);
    },
    publicUrl(src) {
      return /^https?:\/\//.test(src) ? src : bucket().getPublicUrl(bucketPath(src)).data.publicUrl;
    },
    async download(src, dest) {
      if (/^https?:\/\//.test(src)) {                                    // URL complet (ex. jobs.output.url de la engine/)
        const r = await fetch(src);
        if (!r.ok) throw new Error(`descărcare ${src}: HTTP ${r.status}`);
        await writeFile(dest, Buffer.from(await r.arrayBuffer()));
        return;
      }
      const { data, error } = await bucket().download(bucketPath(src));
      if (error) throw new Error(`descărcare media/${bucketPath(src)}: ${error.message}`);
      await writeFile(dest, Buffer.from(await data.arrayBuffer()));
    },
    async upload(path, file, contentType) {
      const { error } = await bucket().upload(path, await readFile(file), { upsert: true, contentType });
      if (error) throw new Error(`urcare media/${path}: ${error.message}`);
    },
    async findOrCreateClip(scriptId, variant) {
      const found = await db.from('clips').select('id').eq('script_id', scriptId).eq('variant', variant).limit(1);
      if (found.error) throw new Error(`clips: ${found.error.message}`);
      if (found.data.length) return found.data[0].id as string;
      const ins = await db.from('clips').insert({ script_id: scriptId, variant, status: 'draft', ai_label: true }).select('id').single();
      if (ins.error) throw new Error(`clips insert: ${ins.error.message}`);
      return ins.data.id as string;
    },
    async updateClip(clipId, f) {
      // la fiecare randare clipul revine la draft: trebuie aprobat din nou
      const { error } = await db.from('clips').update({ video_url: f.video_url, timeline: f.timeline, status: 'draft', ai_label: f.ai_label ?? true }).eq('id', clipId);
      if (error) throw new Error(`clips update: ${error.message}`);
    },
    async getClip(clipId) {
      const { data, error } = await db.from('clips').select('id, variant, timeline').eq('id', clipId).single();
      if (error) throw new Error(`clips ${clipId}: ${error.message}`);
      return data as { id: string; variant: string; timeline: Timeline | null };
    },
  };
}
