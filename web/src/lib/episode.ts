// Ajutoarele emisiunilor (joburi clip.extract): numele afișat și id-ul YouTube al sursei. Folosite de EpisodeView, Emisiune și Clipping.
import type { Job } from './data'

/** Numele emisiunii: titlul dat, altfel linkul, altfel numele fișierului urcat. */
export const episodeLabel = (j: Pick<Job, 'input'>) => (j.input?.title as string) || (j.input?.url as string) || (j.input?.file as string)?.split('/').pop() || 'Emisiune'

/** Id-ul unui clip YouTube din link (watch?v=, youtu.be/, shorts/, live/); null dacă nu e YouTube. */
export function youtubeId(url: string): string | null {
  const m = url.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([\w-]{11})/)
  return m ? m[1] : null
}

// Adresa miniaturii YouTube 16:9 (mqdefault: 320×180, există la orice clip, fără benzile negre ale hqdefault)
const YT_THUMB = (id: string) => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`

/** Coperta 16:9 a emisiunii: miniatura YouTube a sursei, dacă sursa e pe YouTube; altfel null (se folosește un cadru). */
export function episodeThumb(url: string | null | undefined): string | null {
  const id = url ? youtubeId(url) : null
  return id ? YT_THUMB(id) : null
}
