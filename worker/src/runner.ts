// Un pas al workerului: ia un job, îl rulează cu handlerul lui, îl închide.
// Fără bucle sau timere aici, ca să se poată testa direct; bucla e în index.ts.
import type { Queue } from './queue.js';
import type { Handler } from './types.js';

export type StepResult = 'idle' | 'done' | 'failed';

/** Rulează cel mult un job. 'idle' = coada goală pentru tipurile noastre. */
export async function runOnce(
  queue: Queue,
  handlers: Record<string, Handler>,
  workerId: string,
  retrySeconds: number,
  log: (msg: string) => void = console.log,
): Promise<StepResult> {
  const job = await queue.claim(workerId, Object.keys(handlers));  // doar tipurile pe care le știm rula
  if (!job) return 'idle';
  const handler = handlers[job.type];
  try {
    if (!handler) throw new Error(`niciun handler pentru tipul „${job.type}”`);  // n-ar trebui să apară: am cerut doar tipurile noastre
    const r = await handler(job);
    await queue.finish(job.id, { output: r.output, costUsd: r.costUsd });
    log(`job ${job.id} ${job.type}: done`);
    return 'done';
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    await queue.finish(job.id, { error, retrySeconds });            // SQL decide: reîncercare sau failed
    log(`job ${job.id} ${job.type}: eroare (încercarea ${job.attempts}/${job.max_attempts}): ${error}`);
    return 'failed';
  }
}
