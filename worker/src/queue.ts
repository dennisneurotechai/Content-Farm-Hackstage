// Accesul la coada de joburi din Supabase, doar prin funcțiile SQL din migrarea 1
// (claim_job, finish_job, requeue_stale_jobs). Folosit de runner.ts și index.ts.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Job } from './types.js';

/** Rezultatul închiderii unui job: succes (output, cost) sau eroare (se reîncearcă cât mai are încercări). */
export interface Finish {
  output?: Record<string, unknown>;
  error?: string;
  costUsd?: number;
  retrySeconds?: number;
}

/** Ce are nevoie runner-ul de la coadă; în teste se înlocuiește cu o coadă în memorie. */
export interface Queue {
  claim(workerId: string, types: string[]): Promise<Job | null>;
  finish(id: string, result: Finish): Promise<void>;
  requeueStale(minutes: number): Promise<number>;
}

/** Clientul Supabase al workerului, cu cheia service_role (trece peste RLS). */
export const supabaseClient = (url: string, serviceRoleKey: string): SupabaseClient =>
  createClient(url, serviceRoleKey, { auth: { persistSession: false } });

/** Coada reală, prin PostgREST (rpc). Cheia service_role e necesară: funcțiile nu sunt date lui anon. */
export function supabaseQueue(db: SupabaseClient): Queue {
  return {
    async claim(workerId, types) {
      // claim_job ia atomic (FOR UPDATE SKIP LOCKED) cel mai vechi job queued dintre tipurile cerute
      const { data, error } = await db.rpc('claim_job', { p_worker: workerId, p_types: types });
      if (error) throw new Error(`claim_job: ${error.message}`);
      return (data as Job[] | null)?.[0] ?? null;
    },
    async finish(id, r) {
      // finish_job pune done sau, la eroare, queued cu amânare / failed la ultima încercare
      const { error } = await db.rpc('finish_job', {
        p_id: id,
        p_output: r.output ?? null,
        p_error: r.error ?? null,
        p_cost_usd: r.costUsd ?? null,
        ...(r.retrySeconds !== undefined && { p_retry_s: r.retrySeconds }),  // lipsă = valoarea implicită din SQL
      });
      if (error) throw new Error(`finish_job: ${error.message}`);
    },
    async requeueStale(minutes) {
      const { data, error } = await db.rpc('requeue_stale_jobs', { p_minutes: minutes });
      if (error) throw new Error(`requeue_stale_jobs: ${error.message}`);
      return (data as number) ?? 0;
    },
  };
}
