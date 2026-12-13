// Ajutoarele emisiunilor (joburi clip.extract): numele afișat și id-ul YouTube al sursei. Folosite de EpisodeView, Emisiune și Clipping.
import type { Job } from './data'

/** Numele emisiunii: titlul dat, altfel linkul, altfel numele fișierului urcat. */
export const episodeLabel = (j: Pick<Job, 'input'>) => (j.input?.title as string) || (j.input?.url as string) || (j.input?.file as string)?.split('/').pop() || 'Emisiune'

/** Id-ul unui clip YouTube din link (watch?v=, youtu.be/, shorts/, live/); null dacă nu e YouTube. */
export function youtubeId(url: string): string | null {
  const m = url.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([\w-]{11})/)
  return m ? m[1] : null
}
