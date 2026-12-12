import { Link } from 'react-router-dom'
import { LazyVideo } from './Media'
import { CLIP_STATUS, aiTag, cleanHook, mediaUrl, variantName, type Clip, type StoryMeta } from '../lib/data'

export type CardClip = Pick<Clip, 'id' | 'variant' | 'video_url' | 'status' | 'ai_label'>

const mmss = (s?: number) => (s == null ? '–' : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`)
const ORDER = ['A', 'B', 'C']

// Un card pe moment (clipping) sau pe clip (pipeline): miniatura, titlul, hook-ul și variantele ca pastile (CC1).
// Clipurile înlocuite (status 'replaced', CC5) nu apar.
export default function MomentCard({ sb, clips, expected }: { sb: StoryMeta | null | undefined; clips: CardClip[]; expected?: string[] }) {
  const live = clips.filter((c) => c.status !== 'replaced')
  const cover = live.find((c) => c.status === 'approved' && c.video_url) ?? live.find((c) => c.video_url)
  const tag = cover ? aiTag(cover, sb) : aiTag({ ai_label: true }, sb)
  const src = sb?.source
  const dur = src?.end_s != null && src?.start_s != null ? Math.round(src.end_s - src.start_s) : null
  const meta = src?.start_s != null ? `${mmss(src.start_s)}–${mmss(src.end_s)}${dur != null ? ` · ${dur} s` : ''}` : `${live.length} ${live.length === 1 ? 'variantă' : 'variante'}`
  const hook = sb?.shots?.[0]?.on_screen_text ? cleanHook(sb.shots[0].on_screen_text) : ''
  const names = [...new Set(live.length ? live.map((c) => c.variant) : (expected ?? []))].sort((a, b) => (ORDER.indexOf(a) + 1 || 9) - (ORDER.indexOf(b) + 1 || 9) || a.localeCompare(b))

  return (
    <article className="card moment">
      <Link to={cover ? `/clipuri/${cover.id}` : '#'} className={`moment-thumb${cover ? '' : ' shimmer'}`} onClick={(e) => { if (!cover) e.preventDefault() }} aria-label={sb?.title ?? 'Clip'}>
        {cover ? <LazyVideo src={mediaUrl(cover.video_url)!} /> : <span>Se montează</span>}
        {tag && <span className="glass-tag" style={{ top: 6, left: 6, padding: '2px 7px', fontSize: 10 }}>{tag}</span>}
      </Link>
      <div className="moment-body">
        <div className="moment-title">{sb?.title ?? 'Clip'}</div>
        <div className="muted small">{meta}</div>
        {/* Citatul; fără citat păstrăm locul gol, ca toate cardurile să aibă același aspect */}
        {hook ? <div className="soft one-line" style={{ padding: '7px 12px', fontSize: 14 }}>„{hook}”</div> : <div className="soft one-line moment-hook-empty" aria-hidden="true" style={{ padding: '7px 12px', fontSize: 14 }}>–</div>}
        <div className="variant-row">
          {names.map((v) => {
            const c = live.find((x) => x.variant === v)
            const text = variantName(v, sb)
            if (!c?.video_url) return <span key={v} className="pill pill-gray" style={{ opacity: 0.7 }}>{text} · în lucru</span>
            const [st, tone] = CLIP_STATUS[c.status]
            return <Link key={v} to={`/clipuri/${c.id}`} className={`pill pill-${tone === 'gray' ? 'gray' : tone}`} title={st}>{text}{c.status === 'approved' ? ' · aprobat' : c.status === 'rejected' ? ' · respins' : ''}</Link>
          })}
        </div>
      </div>
    </article>
  )
}
