import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { POST_STATUS, money, platformLabel, when, type Metric, type Post } from '../lib/data'
import { useSticky } from '../lib/cache'
import Icon from '../components/Icon'

type PostRow = Post & { clips: { variant: string; script_id: string; scripts: { storyboard: { title?: string } | null } | null } | null }
type Cost = { script_id: string; cost_usd: number | null }

const n = (v: number | null | undefined) => (v == null ? '–' : v.toLocaleString('ro-RO'))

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
    const t = setInterval(load, 60000)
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

  return (
    <>
      <div className="title-row">
        <div>
          <h1>Cifre</h1>
          <p>Ce a prins din clipurile publicate. Se colectează la fiecare oră și intră în următorul scenariu.</p>
        </div>
        <span className="chip-live hide-mobile" style={{ display: 'flex', flexShrink: 0 }}>{lastAt ? `Ultima colectare: ${when(lastAt)}` : 'Nicio colectare încă'}</span>
      </div>

      <div className="clip-grid" style={{ marginBottom: 24 }}>
        {[['Vizualizări', n(sum((m) => m.views))], ['Utilizări ale sunetului', n(sum((m) => m.sound_uses))], ['Clicuri spre bilet', n(totalClicks)], ['Cost mediu pe clip', money(avgCost)]].map(([l, v]) => (
          <div key={l} className="card tight"><div className="muted small">{l}</div><div style={{ fontSize: 32, fontWeight: 600, marginTop: 6, letterSpacing: '-0.02em' }}>{v}</div></div>
        ))}
      </div>

      {posts === null ? (
        <div className="card"><div className="skeleton" style={{ height: 160 }} /></div>
      ) : rows.length === 0 ? (
        <section className="card empty">
          <span className="bubble"><Icon name="bars" size={30} /></span>
          <h2 style={{ fontSize: 20 }}>Nicio postare încă</h2>
          <p className="muted">Cifrele apar după ce aprobi un clip și se publică.</p>
          <Link to="/clipuri" className="btn btn-primary">Vezi clipurile</Link>
        </section>
      ) : (
        <section className="card" style={{ padding: '24px 8px 8px' }}>
          <h2 style={{ padding: '0 16px 12px' }}>Pe postare</h2>
          <div className="show-mobile" style={{ flexDirection: 'column', padding: '0 16px 8px' }}>
            {rows.map((p) => {
              const m = latest.get(p.id)
              const [l, t] = POST_STATUS[p.status]
              return (
                <Link key={p.id} to={`/clipuri/${p.clip_id}`} className="row-line" style={{ color: 'inherit', textDecoration: 'none' }}>
                  <span style={{ flex: '1 1 0', minWidth: 0 }}>
                    <span className="one-line" style={{ display: 'block', fontSize: 14, fontWeight: 600 }}>{(p.clips?.scripts?.storyboard?.title ?? 'Clip') + ' · ' + (p.clips?.variant ?? '')}</span>
                    <span className="one-line muted" style={{ display: 'block', fontSize: 12 }}>{platformLabel(p.platform)} · {n(m?.views)} vizualizări · {n(clicks[p.id] ?? m?.clicks)} clicuri</span>
                  </span>
                  {p.status !== 'published' && <span className={`pill pill-${t}`}>{l}</span>}
                </Link>
              )
            })}
          </div>
          <div className="table-wrap hide-mobile">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col" style={{ width: '30%' }}>Clipul</th>
                  <th scope="col" style={{ width: '14%' }}>Platforma</th>
                  <th scope="col" className="num">Vizualizări</th>
                  <th scope="col" className="num hide-mobile">Aprecieri</th>
                  <th scope="col" className="num hide-mobile">Distribuiri</th>
                  <th scope="col" className="num">Sunet</th>
                  <th scope="col" className="num">Clicuri</th>
                  <th scope="col" className="num hide-mobile">Cost</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => {
                  const m = latest.get(p.id)
                  const [l, t] = POST_STATUS[p.status]
                  return (
                    <tr key={p.id}>
                      <th scope="row">
                        <Link to={`/clipuri/${p.clip_id}`} className="ellipsis" style={{ display: 'block', color: 'inherit', textDecoration: 'none', maxWidth: 300 }}>
                          {(p.clips?.scripts?.storyboard?.title ?? 'Clip') + ' · ' + (p.clips?.variant ?? '')}
                        </Link>
                      </th>
                      <td><span style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}><span>{platformLabel(p.platform)}</span>{p.status !== 'published' && <span className={`pill pill-${t}`}>{l}</span>}</span></td>
                      <td className="num">{n(m?.views)}</td>
                      <td className="num hide-mobile">{n(m?.likes)}</td>
                      <td className="num hide-mobile">{n(m?.shares)}</td>
                      <td className="num">{n(m?.sound_uses)}</td>
                      <td className="num">{n(clicks[p.id] ?? m?.clicks)}</td>
                      <td className="num hide-mobile">{money(cost(p))}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <p className="muted" style={{ fontSize: 12, margin: '16px 8px 0' }}>Cifrele vin de pe TikTok și Instagram, iar clicurile din linkul urmărit; costul e cel măsurat la fiecare pas al clipului.</p>
    </>
  )
}
