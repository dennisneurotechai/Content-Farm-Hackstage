// Pagina unei emisiuni (/clipuri/emisiune/:id, deschisă din Clipuri cu „Deschide emisiunea”): emisiunea însăși (player sau
// YouTube), starea prelucrării și momentele tăiate din ea, fiecare cu variantele lui. Fără formularul de clipping nou
// (acela e în „+ Creează” → Clipuri dintr-o emisiune). Citește prin EpisodeView; nu scrie nimic.
import { useCallback, useState } from 'react'
import { useParams } from 'react-router-dom'
import PageHeader from '../components/PageHeader'
import EpisodeView, { EpisodeSource, type ExtractJob } from '../components/EpisodeView'
import { episodeLabel } from '../lib/episode'
import '../styles/clipuri.css'

export default function Emisiune() {
  const { id } = useParams()
  const [job, setJob] = useState<ExtractJob | null>(null)
  const onJob = useCallback((j: ExtractJob | null) => setJob(j), [])
  if (!id) return null
  return (
    <>
      <PageHeader title={job ? episodeLabel(job) : 'Emisiunea'} subtitle="Emisiunea și momentele tăiate din ea. Deschide un moment ca să alegi varianta și s-o aprobi." />
      {job && <EpisodeSource job={job} />}
      <section className="clipping-ep" aria-label="Momentele emisiunii">
        <EpisodeView jobId={id} onJob={onJob} />
      </section>
    </>
  )
}
