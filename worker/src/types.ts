// Tipurile comune ale workerului: rândul din tabela jobs (contractul din docs/02-plan.md)
// și forma rezultatului unui handler. Folosite de queue.ts, runner.ts și handlers/.

/** Un rând din public.jobs, așa cum îl întoarce funcția SQL claim_job. */
export interface Job {
  id: string;
  type: string;                                 // ex. 'noop', 'montage.render'
  input: Record<string, unknown>;               // parametrii jobului, scriși de cine l-a pus în coadă
  status: 'queued' | 'running' | 'done' | 'failed';
  provider: string | null;
  model: string | null;
  attempts: number;                             // câte încercări, inclusiv cea curentă
  max_attempts: number;
  script_id: string | null;
  clip_id: string | null;
  avatar_id: string | null;
}

/** Ce întoarce un handler la succes: output-ul scris în jobs.output și costul măsurat. */
export interface HandlerResult {
  output: Record<string, unknown>;
  costUsd?: number;                             // costul real; lipsă = nu se atinge cost_usd
}

/** Un handler rulează un tip de job. Aruncă o eroare dacă jobul a eșuat. */
export type Handler = (job: Job) => Promise<HandlerResult>;
