// Cardul unui moment (clipping din emisiune) sau al unui clip generat (pipeline): miniatura verticală, titlul pe două rânduri,
// intervalul din emisiune, citatul pe un rând și variantele ca pastile lipite de bază (CC1, docs/17-interfata.md regula 4).
// Folosit de pages/Clipuri.tsx (biblioteca) și pages/Clipping.tsx (momentele unei emisiuni). Doar afișare: nu scrie nimic.
// Clipurile înlocuite (status 'replaced', CC5) nu apar. Stilurile: styles/clipuri.css.
import { Link } from 'react-router-dom'
import { LazyVideo } from './Media'
import Icon from './Icon'
import { CLIP_STATUS, aiTag, cleanHook, mediaUrl, variantName, type Clip, type StoryMeta } from '../lib/data'
import '../styles/clipuri.css'

export type CardClip = Pick<Clip, 'id' | 'variant' | 'video_url' | 'status' | 'ai_label'>

// Secunde → m:ss, pentru intervalul momentului din emisiune.
const mmss = (s?: number) => (s == null ? '–' : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`)
// Ordinea variantelor clasice (A, B, C); restul după nume.
const ORDER = ['A', 'B', 'C']

// sb: storyboard-ul momentului; clips: variantele lui; expected: variantele așteptate cât timp montajul nu le-a scris încă.
export default function MomentCard({ sb, clips, expected }: { sb: StoryMeta | null | undefined; clips: CardClip[]; expected?: string[] }) {
  const live = clips.filter((c) => c.status !== 'replaced')
  // Coperta: varianta aprobată, altfel prima cu video.
  const cover = live.find((c) => c.status === 'approved' && c.video_url) ?? live.find((c) => c.video_url)
  const tag = cover ? aiTag(cover, sb) : aiTag({ ai_label: true }, sb)
  const src = sb?.source
  const dur = src?.end_s != null && src?.start_s != null ? Math.round(src.end_s - src.start_s) : null
  const meta = src?.start_s != null ? `${mmss(src.start_s)}–${mmss(src.end_s)}${dur != null ? ` · ${dur} s` : ''}` : `${live.length} ${live.length === 1 ? 'variantă' : 'variante'}`
  const hook = sb?.shots?.[0]?.on_screen_text ? cleanHook(sb.shots[0].on_screen_text) : ''
  const names = [...new Set(live.length ? live.map((c) => c.variant) : (expected ?? []))].sort((a, b) => (ORDER.indexOf(a) + 1 || 9) - (ORDER.indexOf(b) + 1 || 9) || a.localeCompare(b))
  const title = sb?.title ?? 'Clip'

  // Placeholderul miniaturii: cu text „Se montează” când nu există încă video; fără text sub un video care se încarcă.
  const placeholder = (
    <div className={`moment-ph${cover ? '' : ' working'}`} aria-hidden={cover ? true : undefined}>
      <span className="moment-ph-ic"><Icon name={cover ? 'play' : 'clip'} size={18} /></span>
      {!cover && <span>Se montează</span>}
    </div>
  )

  return (
    <article className="card moment">
      {/* Miniatura: legătură spre clip doar când există video; altfel un bloc neinteractiv cu placeholderul. */}
      {cover ? (
        <Link to={`/clipuri/${cover.id}`} className="moment-thumb is-ready" aria-label={title}>
          {placeholder}
          <LazyVideo src={mediaUrl(cover.video_url)!} />
          {tag && <span className="glass-tag moment-tag">{tag}</span>}
        </Link>
      ) : (
        <div className="moment-thumb">
          {placeholder}
          {tag && <span className="glass-tag moment-tag">{tag}</span>}
        </div>
      )}
      <div className="moment-body">
        <div className="moment-title">{cover ? <Link to={`/clipuri/${cover.id}`}>{title}</Link> : title}</div>
        <div className="moment-meta">{meta}</div>
        {/* Citatul; fără citat păstrăm locul gol (ascuns), ca toate cardurile să aibă același aspect. */}
        {hook ? <div className="soft one-line moment-hook">„{hook}”</div> : <div className="soft one-line moment-hook moment-hook-empty" aria-hidden="true">–</div>}
        {/* Variantele: legături spre fiecare; cele încă nemontate apar gri, „în lucru”. */}
        <div className="variant-row">
          {names.map((v) => {
            const c = live.find((x) => x.variant === v)
            const text = variantName(v, sb)
            if (!c?.video_url) return <span key={v} className="pill pill-gray">{text} · în lucru</span>
            const [st, tone] = CLIP_STATUS[c.status]
            return <Link key={v} to={`/clipuri/${c.id}`} className={`pill pill-${tone}`} title={st}>{text}{c.status === 'approved' ? ' · aprobat' : c.status === 'rejected' ? ' · respins' : ''}</Link>
          })}
        </div>
      </div>
    </article>
  )
}
