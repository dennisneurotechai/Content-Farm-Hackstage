// Handlerul de probă „noop”: nu face nimic, doar confirmă că un job pus din SQL
// trece singur din queued în done (criteriul de „gata” al M1).
import type { Handler } from '../types.js';

/** Întoarce input-ul înapoi și ora rulării; cost zero. Cu input.fail = true aruncă, pentru probe de reîncercare. */
export const noop: Handler = async (job) => {
  if (job.input?.fail === true) throw new Error('noop: eșec cerut prin input.fail');
  return { output: { echo: job.input, ran_at: new Date().toISOString() }, costUsd: 0 };
};
