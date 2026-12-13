// O emisiune procesată (un job clip.extract): cardul cu starea (transcriere, momente, montaj) și momentele tăiate din ea.
// Folosit de pagina emisiunii (/clipuri/emisiune/:id, cu emisiunea însăși deasupra) și de /clipping (emisiunea aleasă din listă).
// Citește jobs (rândul emisiunii), scripts (momentele, source.job_id) și clips (variantele), live prin Realtime. Nu scrie nimic.
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { JOB_STATUS, mediaUrl, money, when, type Job, type StoryMeta } from '../lib/data'
import Icon from './Icon'
import { episodeLabel, youtubeId } from '../lib/episode'
import MomentCard, { type CardClip } from './MomentCard'
import Pager, { paged } from './Pager'
import { loadPublished, type Published } from '../lib/posts'

// Câte momente are o pagină a emisiunii (trei rânduri de câte 4 pe desktop)
const PAGE = 12

export type ExtractJob = Job & { output: { duration_s?: number; moments?: { script_id: string; title: string }[] } | null }
type Moment = { id: string; storyboard: StoryMeta | null }
type ClipLite = CardClip & { script_id: string }

// Emisiunea însăși: fișierul urcat se vede în player; un link YouTube se vede încorporat; alt link, ca buton spre sursă.
export function EpisodeSource({ job }: { job: Pick<Job, 'input'> }) {
  const file = job.input?.file as string | undefined, url = job.input?.url as string | undefined
  const yt = url ? youtubeId(url) : null
  if (file) return <div className="ep-source"><video src={mediaUrl(file) ?? undefined} controls playsInline preload="metadata" /></div>
  if (yt) return (
    <div className="ep-source">
      <iframe src={`https://www.youtube-nocookie.com/embed/${yt}`} title={episodeLabel(job)} allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen loading="lazy" />
    </div>
  )
  if (url) return <a className="btn btn-secondary" href={url} target="_blank" rel="noreferrer"><Icon name="external" size={16} />Deschide emisiunea la sursă</a>
  return null
}

export default function EpisodeView({ jobId, onJob }: { jobId: string; onJob?: (j: ExtractJob | null) => void }) {
  const [job, setJob] = useState<ExtractJob | null | undefined>(undefined)
  const [moments, setMoments] = useState<Moment[]>([])
  const [clips, setClips] = useState<ClipLite[]>([])
  const [page, setPage] = useState(0)                         // pagina momentelor
  const [published, setPublished] = useState<Published>({})   // rețelele pe care a ieșit fiecare clip

  // Rândul emisiunii, momentele ei (scripts cu source.job_id) și variantele lor (clips)
  const load = useCallback(async () => {
    if (!supabase) return
    const [j, s] = await Promise.all([
      supabase.from('jobs').select('*').eq('id', jobId).maybeSingle(),
      supabase.from('scripts').select('id, storyboard').eq('storyboard->source->>job_id', jobId).order('created_at'),
    ])
    const ej = (j.data as ExtractJob | null) ?? null
    setJob(ej); onJob?.(ej)
    const ms = (s.data as Moment[]) ?? []
    setMoments(ms)
    if (ms.length) {
      const c = await supabase.from('clips').select('id, script_id, variant, video_url, status, ai_label').in('script_id', ms.map((m) => m.id)).order('variant')
      setClips((c.data as ClipLite[]) ?? [])
    } else setClips([])
    setPublished(await loadPublished())
  }, [jobId, onJob])

  useEffect(() => {
    const sb = supabase
    if (!sb) return
    load()
    const ch = sb.channel(`ep-${jobId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'jobs', filter: `id=eq.${jobId}` }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'clips' }, () => load())
      .subscribe()
    return () => { sb.removeChannel(ch) }
  }, [jobId, load])

  if (job === undefined) return <div className="skeleton shimmer clip-skel" />
  if (job === null) return <section className="card empty"><h2>Emisiunea nu există</h2></section>

  const running = job.status === 'queued' || job.status === 'running'
  const pg = paged(moments, page, PAGE)   // momentele paginii curente
  const live = clips.filter((c) => c.status !== 'replaced')
  const expected = moments.reduce((t, m) => t + Math.max(live.filter((c) => c.script_id === m.id).length, m.storyboard?.preset === 'headline' ? 1 : 3), 0)
  const ready = live.filter((c) => c.video_url).length
  const steps: [string, boolean][] = [
    ['Transcriere', moments.length > 0 || job.status === 'done'],
    ['Momente alese', moments.length > 0],
    [`Montaj ${expected ? `${ready}/${expected}` : ''}`.trim(), expected > 0 && ready >= expected],
  ]
  const meta = [job.output?.duration_s ? `${Math.round(job.output.duration_s / 60)} min` : null, moments.length ? `${moments.length} ${moments.length === 1 ? 'moment' : 'momente'}` : null, job.cost_usd ? `cost ${money(job.cost_usd)}` : null, when(job.created_at)].filter(Boolean).join(' · ')
  const [t, tone] = running ? ['Se taie', 'blue'] : job.status === 'done' && expected > 0 && ready < expected ? ['Se montează', 'blue'] : JOB_STATUS[job.status]

  return (
    <>
      <section className="card tight ep-head">
        <div className="clipping-ep-top">
          <div>
            <h2 className="one-line">{episodeLabel(job)}</h2>
            <div className="clipping-ep-meta one-line">{meta}</div>
          </div>
          <span className={`pill pill-${tone}`}>{t}</span>
        </div>
        {job.status === 'failed' && job.error ? <div className="alert alert-error">{job.error}</div> : (
          <div className="ep-steps">
            {steps.map(([s, ok], i) => {
              const active = !ok && (i === 0 || steps[i - 1][1])
              return <span key={s} className={ok ? 'ok' : active ? 'now' : ''}>{ok ? <Icon name="check" size={13} /> : <b>{i + 1}</b>}{s}</span>
            })}
          </div>
        )}
      </section>
      <div className="moments">
        {moments.length === 0 && running && [0, 1].map((i) => <div key={i} className="skeleton shimmer clip-skel" />)}
        {pg.rows.map((m) => <MomentCard key={m.id} sb={m.storyboard} clips={clips.filter((c) => c.script_id === m.id)} expected={m.storyboard?.preset === 'headline' ? ['A'] : ['A', 'B', 'C']} published={published} />)}
      </div>
      <Pager page={pg.page} pages={pg.pages} total={moments.length} unit="momente" onPage={setPage} />
    </>
  )
}
