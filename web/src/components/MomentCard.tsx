// Cardul unui moment (clipping din emisiune) sau al unui clip generat (pipeline), în format vertical 9:16, ca un profil de Reels:
// primul cadru al clipului pe toată fața cardului, gradient jos cu titlul (2 rânduri), durata și eticheta AI, starea în colț,
// iar sub imagine variantele ca butoane mici (a.pill). La hover (doar cu mouse), după 200 ms, pornește previzualizarea fără sunet.
// Folosit de pages/Clipuri.tsx (biblioteca) și pages/Clipping.tsx (momentele unei emisiuni). Doar afișare: nu scrie nimic.
// Clipurile înlocuite (status 'replaced', CC5) nu apar. Stilurile: styles/clipuri.css (secțiunea „Cardul de moment”).
import { useEffect, useRef, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import Icon from './Icon'
import { platformsOf, type Published } from '../lib/posts'
import { CLIP_STATUS, aiTag, mediaUrl, platformLabel, variantName, type Clip, type StoryMeta } from '../lib/data'
import '../styles/clipuri.css'
import { POSTER_AT_S, VideoCover } from './Media'

export type CardClip = Pick<Clip, 'id' | 'variant' | 'video_url' | 'status' | 'ai_label'>

// Ordinea variantelor clasice (A, B, C); restul după nume.
const ORDER = ['A', 'B', 'C']
// Întârzierea până pornește previzualizarea la hover (un mouse care doar trece peste card nu pornește nimic).
const HOVER_DELAY_MS = 200
// Secunda din clip folosită ca afiș (primul cadru util, după eventualul negru de început).
// Câte carduri intră în cascadă la apariție (restul apar direct).
const CASCADE_MAX = 12

// Singurul video care rulează în previzualizare, pe toată pagina: cel nou îl oprește pe cel vechi.
let playing: HTMLVideoElement | null = null

// Oprește un video de previzualizare și îl readuce la cadrul-afiș.
function stopPreview(v: HTMLVideoElement | null) {
  if (!v) return
  v.pause()
  v.currentTime = POSTER_AT_S
  if (playing === v) playing = null
}

// Previzualizarea e permisă doar pe dispozitive cu hover real și fără „mișcare redusă” (CSS-ul nu oprește play()).
const canPreview = () => typeof window !== 'undefined'
  && window.matchMedia('(hover: hover) and (pointer: fine)').matches
  && !window.matchMedia('(prefers-reduced-motion: reduce)').matches

// Starea momentului, pentru eticheta din colț: aprobat > de aprobat > respins > se montează.
function stateOf(live: CardClip[]): [string, string] {
  if (live.some((c) => c.status === 'approved')) return [CLIP_STATUS.approved[0], CLIP_STATUS.approved[1]]
  if (live.some((c) => c.status === 'draft' && c.video_url)) return [CLIP_STATUS.draft[0], CLIP_STATUS.draft[1]]
  if (live.length && live.every((c) => c.status === 'rejected')) return [CLIP_STATUS.rejected[0], CLIP_STATUS.rejected[1]]
  return ['Se montează', 'gray']
}

// sb: storyboard-ul momentului; clips: variantele lui; expected: variantele așteptate cât timp montajul nu le-a scris încă;
// index: poziția în grilă, pentru intrarea în cascadă (opțional; fără el, cardul apare fără întârziere).
// published: rețelele pe care au ieșit clipurile (lib/posts.ts); cu măcar una, cardul arată „Publicat” cu iconițele lor.
export default function MomentCard({ sb, clips, expected, index, published }: { sb: StoryMeta | null | undefined; clips: CardClip[]; expected?: string[]; index?: number; published?: Published }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const timer = useRef<number | undefined>(undefined)

  // La demontare: anulează pornirea programată și eliberează previzualizarea, dacă era a acestui card.
  useEffect(() => () => { window.clearTimeout(timer.current); if (playing === videoRef.current) stopPreview(videoRef.current) }, [])

  const live = clips.filter((c) => c.status !== 'replaced')
  // Coperta: varianta aprobată, altfel prima cu video.
  const cover = live.find((c) => c.status === 'approved' && c.video_url) ?? live.find((c) => c.video_url)
  const src = cover ? mediaUrl(cover.video_url) : null
  const tag = cover ? aiTag(cover, sb) : aiTag({ ai_label: true }, sb)
  const s = sb?.source
  const dur = s?.end_s != null && s?.start_s != null ? Math.round(s.end_s - s.start_s) : null
  const names = [...new Set(live.length ? live.map((c) => c.variant) : (expected ?? []))].sort((a, b) => (ORDER.indexOf(a) + 1 || 9) - (ORDER.indexOf(b) + 1 || 9) || a.localeCompare(b))
  const title = sb?.title ?? 'Clip'
  const [state, tone] = stateOf(live)

  // Hover: după 200 ms oprește orice alt video și pornește acesta, fără sunet; ieșirea anulează și oprește.
  const enter = () => {
    if (!canPreview() || !videoRef.current) return
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      const v = videoRef.current
      if (!v) return
      if (playing && playing !== v) stopPreview(playing)
      playing = v
      v.play().catch(() => { if (playing === v) playing = null })   // play() poate fi refuzat (fișier lipsă, politică de autoplay)
    }, HOVER_DELAY_MS)
  }
  const leave = () => { window.clearTimeout(timer.current); stopPreview(videoRef.current) }

  // Întârzierea de intrare (30 ms pe poziție) doar pentru primele 12 carduri; restul apar fără cascadă.
  const enterStyle = index != null && index < CASCADE_MAX ? ({ '--i': index } as CSSProperties) : undefined

  // Fața cardului: posterul WebP (VideoCover; clipul se încarcă doar la previzualizare), gradientul și textele.
  // Rețelele pe care a ieșit deja oricare variantă a momentului
  const nets = platformsOf(live.map((c) => c.id), published)
  const face = (
    <>
      {src ? (
        <VideoCover src={src} videoRef={videoRef} className="mc-video" loop />
      ) : (
        // Fără video încă: montajul lucrează; iconița pulsează discret.
        <span className="mc-working" aria-hidden="true"><span className="mc-working-ic"><Icon name="clip" size={20} /></span></span>
      )}
      {nets.length > 0 ? (
        // Publicat: pastila verde cu iconița fiecărei rețele (Instagram, TikTok), în locul stării
        <span className="pill pill-green mc-state mc-published" title={`Publicat pe ${nets.map(platformLabel).join(' și ')}`}>
          Publicat{nets.map((n) => <Icon key={n} name={n === 'tiktok' ? 'tiktok' : 'instagram'} size={14} />)}
        </span>
      ) : <span className={`pill pill-${tone} mc-state`}>{state}</span>}
      <span className="mc-shade" aria-hidden="true" />
      <span className="mc-caption">
        <span className="mc-title">{title}</span>
        <span className="mc-meta">
          {dur != null && <span>{dur} s</span>}
          {tag && <span className="mc-tag">{tag}</span>}
        </span>
      </span>
    </>
  )

  return (
    <div className={`mc-slot${enterStyle ? ' mc-enter' : ''}`} style={enterStyle}>
      <article className="card moment mc" onPointerEnter={enter} onPointerLeave={leave}>
        {/* Imaginea: legătură spre clip doar când există video; altfel un bloc neinteractiv „Se montează”. */}
        {cover ? (
          <Link to={`/clipuri/${cover.id}`} className="mc-media" aria-label={`${title}, ${state}`}>{face}</Link>
        ) : (
          <div className="mc-media is-working">{face}</div>
        )}
        {/* Variantele: butoane mici spre fiecare; cele încă nemontate apar ca etichete gri „în lucru”. */}
        <div className="mc-variants">
          {names.map((v) => {
            const c = live.find((x) => x.variant === v)
            const text = variantName(v, sb)
            if (!c?.video_url) return <span key={v} className="pill pill-gray">{text} · în lucru</span>
            const [st, t] = CLIP_STATUS[c.status]
            return <Link key={v} to={`/clipuri/${c.id}`} className={`pill pill-${t}`} title={st}>{text}</Link>
          })}
        </div>
      </article>
    </div>
  )
}
