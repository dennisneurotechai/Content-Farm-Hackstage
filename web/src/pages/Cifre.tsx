// Pagina Cifre (ruta /cifre; docs/17-interfata.md, docs/design/ecrane/Cifre.dc.html): rezultatele clipurilor publicate.
// Citește ultimele cifre pe postare din `metrics`, clicurile din `post_clicks` și costul din `script_costs` (la fiecare minut); nu scrie nimic.
// Așezarea: PageHeader (titlu, ora ultimei colectări), rândul de 4 cifre-cheie în carduri egale, apoi tabelul pe postare
// (rânduri compacte pe telefon) sau ecranul gol. Stilurile grupului: web/src/styles/trenduri.css.
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { POST_STATUS, money, platformLabel, when, type Metric, type Post } from '../lib/data'
import { useSticky } from '../lib/cache'
import Icon, { type IconName } from '../components/Icon'
import PageHeader from '../components/PageHeader'
import '../styles/trenduri.css'

type PostRow = Post & { clips: { variant: string; script_id: string; scripts: { storyboard: { title?: string } | null } | null } | null }
type Cost = { script_id: string; cost_usd: number | null }

const n = (v: number | null | undefined) => (v == null ? '–' : v.toLocaleString('ro-RO'))
const REFRESH_MS = 60000       // cât de des reîncărcăm cifrele
// Titlul clipului unei postări, cu varianta
const title = (p: PostRow) => (p.clips?.scripts?.storyboard?.title ?? 'Clip') + ' · ' + (p.clips?.variant ?? '')

// Cifre (docs/design/ecrane/Cifre.dc.html): ultimele cifre pe postare din `metrics`, clicurile din `post_clicks`, costul din `script_costs`.
export default function Cifre() {
  const [posts, setPosts] = useSticky<PostRow[] | null>('cifre.posts', null)
  const [metrics, setMetrics] = useSticky<Metric[]>('cifre.metrics', [])
  const [clicks, setClicks] = useSticky<Record<string, number>>('cifre.clicks', {})
  const [costs, setCosts] = useSticky<Cost[]>('cifre.costs', [])

  useEffect(() => {
    if (!supabase) return
    const sb = supabase
    async function load() {
      const [p, m, c, k] = await Promise.all([
        sb.from('posts').select('*, clips(variant, script_id, scripts(title:storyboard->>title))').order('created_at', { ascending: false }).limit(100),
        sb.from('metrics').select('*').order('captured_at', { ascending: false }).limit(1000),
        sb.from('post_clicks').select('post_id, clicks'),
        sb.from('script_costs').select('script_id, cost_usd'),
      ])
      setPosts(((p.data as unknown as (PostRow & { clips: { scripts: { title?: string } | null } | null })[]) ?? []).map((x) => ({ ...x, clips: x.clips ? { ...x.clips, scripts: { storyboard: { title: x.clips.scripts?.title } } } : null })))
      setMetrics((m.data as Metric[]) ?? [])
      setClicks(Object.fromEntries(((c.data as { post_id: string; clicks: number }[]) ?? []).map((x) => [x.post_id, x.clicks])))
      setCosts((k.data as Cost[]) ?? [])
    }
    load()
    const t = setInterval(load, REFRESH_MS)
    return () => clearInterval(t)
  }, [])

  const latest = new Map<string, Metric>()
  for (const m of metrics) if (!latest.has(m.post_id)) latest.set(m.post_id, m)
  const rows = posts ?? []
  const sum = (f: (m: Metric) => number | null) => rows.reduce((t, p) => t + (f(latest.get(p.id) ?? ({} as Metric)) ?? 0), 0)
  const totalClicks = rows.reduce((t, p) => t + (clicks[p.id] ?? latest.get(p.id)?.clicks ?? 0), 0)
  const scriptIds = new Set(rows.map((p) => p.clips?.script_id).filter(Boolean))
  const costed = costs.filter((c) => scriptIds.has(c.script_id) && c.cost_usd != null)
  const avgCost = costed.length ? costed.reduce((t, c) => t + (c.cost_usd ?? 0), 0) / costed.length : null
  const lastAt = metrics[0]?.captured_at
  const cost = (p: PostRow) => costs.find((c) => c.script_id === p.clips?.script_id)?.cost_usd ?? null

  // Cele 4 cifre-cheie: eticheta, valoarea (liniuță cât nu e nicio postare), iconița și o lămurire scurtă
  const none = rows.length === 0
  const kpis: [string, string, IconName, string][] = [
    ['Vizualizări', none ? '–' : n(sum((m) => m.views)), 'play', 'TikTok și Instagram'],
    ['Utilizări ale sunetului', none ? '–' : n(sum((m) => m.sound_uses)), 'bars', 'clipuri pe sunetul nostru'],
    ['Clicuri spre bilet', none ? '–' : n(totalClicks), 'trend', 'din linkul urmărit'],
    ['Cost mediu pe clip', money(avgCost), 'clip', 'măsurat la fiecare pas'],
  ]

  return (
    <>
      <PageHeader
        title="Cifre"
        subtitle="Ce a prins din clipurile publicate. Se colectează la fiecare oră și intră în următorul scenariu."
        meta={<span className="tr-live"><span className={`dot${lastAt ? ' on' : ''}`} />{lastAt ? `Ultima colectare: ${when(lastAt)}` : 'Nicio colectare încă'}</span>}
      />

      <div className="tr-kpis">
        {kpis.map(([l, v, ic, h]) => (
          <div key={l} className="card tr-kpi">
            <div className="tr-kpi-top"><span className="tr-kpi-ic"><Icon name={ic} size={18} /></span><span className="tr-kpi-label">{l}</span></div>
            <div className="tr-kpi-value">{v}</div>
            <div className="tr-kpi-hint one-line">{h}</div>
          </div>
        ))}
      </div>

      {posts === null ? (
        <div className="card"><div className="skeleton shimmer tr-skeleton-sm" /></div>
      ) : rows.length === 0 ? (
        <section className="card empty">
          <span className="bubble"><Icon name="bars" size={30} /></span>
          <h2 className="tr-empty-title">Nicio postare încă</h2>
          <p className="muted">Cifrele apar aici după ce aprobi un clip și se publică.</p>
          <Link to="/clipuri" className="btn btn-primary btn-sm"><Icon name="clip" size={16} />Vezi clipurile</Link>
        </section>
      ) : (
        <section className="card tr-posts" aria-labelledby="tr-posts-title">
          <h2 id="tr-posts-title">Pe postare</h2>
          {/* Telefon: un rând compact pe postare */}
          <div className="tr-posts-mobile">
            {rows.map((p) => {
              const m = latest.get(p.id)
              const [l, t] = POST_STATUS[p.status]
              return (
                <Link key={p.id} to={`/clipuri/${p.clip_id}`} className="row-line tr-post-line">
                  <span className="tr-post-body">
                    <span className="one-line tr-post-title">{title(p)}</span>
                    <span className="one-line tr-post-meta">{platformLabel(p.platform)} · {n(m?.views)} vizualizări · {n(clicks[p.id] ?? m?.clicks)} clicuri</span>
                  </span>
                  {p.status !== 'published' && <span className={`pill pill-${t}`}>{l}</span>}
                </Link>
              )
            })}
          </div>
          {/* Desktop: tabelul complet */}
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col" style={{ width: '30%' }}>Clipul</th>
                  <th scope="col" style={{ width: '14%' }}>Platforma</th>
                  <th scope="col" className="num">Vizualizări</th>
                  <th scope="col" className="num">Aprecieri</th>
                  <th scope="col" className="num">Distribuiri</th>
                  <th scope="col" className="num">Sunet</th>
                  <th scope="col" className="num">Clicuri</th>
                  <th scope="col" className="num">Cost</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => {
                  const m = latest.get(p.id)
                  const [l, t] = POST_STATUS[p.status]
                  return (
                    <tr key={p.id}>
                      <th scope="row"><Link to={`/clipuri/${p.clip_id}`} className="ellipsis tr-post-link">{title(p)}</Link></th>
                      <td><span className="tr-post-platform"><span>{platformLabel(p.platform)}</span>{p.status !== 'published' && <span className={`pill pill-${t}`}>{l}</span>}</span></td>
                      <td className="num">{n(m?.views)}</td>
                      <td className="num">{n(m?.likes)}</td>
                      <td className="num">{n(m?.shares)}</td>
                      <td className="num">{n(m?.sound_uses)}</td>
                      <td className="num">{n(clicks[p.id] ?? m?.clicks)}</td>
                      <td className="num">{money(cost(p))}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <p className="tr-footnote">Cifrele vin de pe TikTok și Instagram, iar clicurile din linkul urmărit; costul e cel măsurat la fiecare pas al clipului.</p>
    </>
  )
}
