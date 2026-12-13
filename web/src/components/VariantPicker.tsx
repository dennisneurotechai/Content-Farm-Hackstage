// Alegerea variantei sub player-ul clipului (Clip.tsx): în loc de file cu nume tăiate (Headline / Signature / Clean),
// câte un rând pe variantă cu miniatura, numele, ce o deosebește (textul de pe primul cadru și stilul subtitrării) și starea.
// Datele vin din clips.timeline.overrides (subtitle_style, hook_text) și din storyboard; nu scrie nimic.
import { useNavigate } from 'react-router-dom'
import { CLIP_STATUS, SUBTITLE_STYLE_LABEL, cleanHook, mediaUrl, variantName, type Clip, type StoryMeta } from '../lib/data'
import { posterOf } from './Media'

type Variant = Clip & { timeline: unknown }
type Overrides = { subtitle_style?: string; hook_text?: string; shot_order?: unknown; music?: unknown }

/** Ce deosebește varianta: textul de pe primul cadru (al ei sau cel din storyboard) și stilul subtitrării. */
function describe(v: Variant, sb: StoryMeta | null | undefined): { hook: string | null; style: string | null } {
  const ov = ((v.timeline as { overrides?: Overrides } | null)?.overrides ?? {}) as Overrides
  const hook = ov.hook_text ?? sb?.shots?.[0]?.on_screen_text ?? null
  return { hook: hook ? cleanHook(hook) : null, style: ov.subtitle_style ? (SUBTITLE_STYLE_LABEL[ov.subtitle_style] ?? null) : null }
}

export default function VariantPicker({ variants, current, sb }: { variants: Variant[]; current: string; sb: StoryMeta | null | undefined }) {
  const nav = useNavigate()
  return (
    <section className="variants" aria-labelledby="variants-title">
      <div className="variants-head">
        <h2 id="variants-title">Variantele</h2>
        <p>Același moment, cu alt text la început sau alt stil de subtitrare. Alegi una și o aprobi.</p>
      </div>
      <ul className="variants-list">
        {variants.map((v, i) => {
          const d = describe(v, sb), url = mediaUrl(v.video_url), poster = url ? posterOf(url) : ''
          const [st, tone] = CLIP_STATUS[v.status]
          return (
            <li key={v.id}>
              <button type="button" className={`variant${v.id === current ? ' on' : ''}`} aria-current={v.id === current ? 'true' : undefined} onClick={() => nav(`/clipuri/${v.id}`)}>
                <span className="variant-thumb" aria-hidden="true">{poster && <img src={poster} alt="" loading="lazy" decoding="async" />}</span>
                <span className="variant-body">
                  <span className="variant-top"><b>{i + 1}. {variantName(v.variant, sb)}</b><span className={`pill pill-${tone}`}>{st}</span></span>
                  {d.hook && <span className="variant-hook">„{d.hook}”</span>}
                  {d.style && <span className="variant-style">{d.style}</span>}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
