import { useEffect, useState } from 'react'
import { useNavigate, NavLink } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { when } from '../lib/data'
import FilterBar from '../components/FilterBar'
import { useSticky } from '../lib/cache'
import Icon from '../components/Icon'

// Ce scrie trends.scan în `structure` (docs/DECISIONS.md, 16:56 și 17:10, Cristian).
type Struct = {
  type?: 'video' | 'sound'; platform?: string; account?: string; accounts?: string[]
  score?: number; potential?: string; why?: string; class?: 'personaj' | 'format' | 'trend' | null; region?: 'RO' | 'INT' | null
  recipe?: string; reuse?: string; cover?: string; thumbnail?: string; hook_type?: string; source?: string; age_h?: number; duration_s?: number; scanned_at?: string
  metrics?: { views?: number; views_per_hour?: number; outperformance?: number; engagement_rate?: number }
}
type Trend = { id: string; name: string; structure: Struct | null; hook: string | null; sound_cue: string | null; source_url: string | null; created_at: string }
type Kind = 'all' | 'personaj' | 'format' | 'trend' | 'sound'
type Region = 'all' | 'RO' | 'INT'

const CLASS: Record<string, [string, string]> = { personaj: ['Personaj', 'blue'], format: ['Format', 'green'], trend: ['Trend', 'amber'], sound: ['Sunet', 'gray'] }
const n = (v?: number) => (v == null ? '–' : v >= 1e6 ? `${(v / 1e6).toLocaleString('ro-RO', { maximumFractionDigits: 1 })} mil.` : v >= 1e3 ? `${(v / 1e3).toLocaleString('ro-RO', { maximumFractionDigits: 1 })} mii` : String(Math.round(v)))
const scoreTone = (s?: number) => (s == null ? 'gray' : s >= 70 ? 'green' : s >= 45 ? 'blue' : 'gray')
const videoId = (u: string | null) => u?.match(/video\/(\d+)/)?.[1] ?? null
const kindOf = (t: Trend): Exclude<Kind, 'all'> | null => (t.structure?.type === 'sound' ? 'sound' : t.structure?.class ?? null)

// Anteprima: miniatura din metadate (structure.cover, când o scrie radarul) sau un fundal cu play; la apăsare, embed-ul TikTok.
function Preview({ t, big, onPlay }: { t: Trend; big?: boolean; onPlay: (id: string) => void }) {
  const id = videoId(t.source_url)
  const cover = t.structure?.cover ?? t.structure?.thumbnail
  return (
    <button type="button" className={`trend-thumb${big ? ' big' : ''}`} disabled={!id} onClick={() => id && onPlay(id)} aria-label={`Vezi clipul ${t.structure?.account ? '@' + t.structure.account : ''}`}>
      {cover ? <img src={cover} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" /> : <span className="trend-thumb-bg" />}
      {id && <span className="play-dot"><Icon name="play" size={big ? 22 : 14} /></span>}
      {big && t.structure?.account && <span className="glass-tag" style={{ top: 'auto', bottom: 10, left: 10 }}>@{t.structure.account}</span>}
    </button>
  )
}

// Trenduri / radarul viral (docs/design/ecrane/Trenduri.dc.html, T4): din tabela `trends`, ordonate după scor.
export default function Trenduri() {
  const nav = useNavigate()
  const [rows, setRows] = useSticky<Trend[] | null>('trenduri', null)
  const [q, setQ] = useState('')
  const [kind, setKind] = useState<Kind>('all')
  const [region, setRegion] = useState<Region>('all')
  const [play, setPlay] = useState<string | null>(null)

  useEffect(() => {
    const sb = supabase
    if (!sb) return
    const load = () => sb.from('trends').select('*').limit(200).then(({ data }) => {
      const list = ((data as Trend[]) ?? []).sort((a, b) => (b.structure?.score ?? -1) - (a.structure?.score ?? -1))
      setRows(list)
    })
    load()
    const ch = sb.channel('trends').on('postgres_changes', { event: '*', schema: 'public', table: 'trends' }, () => load()).subscribe()
    return () => { sb.removeChannel(ch) }
  }, [])

  const all = rows ?? []
  const count = (k: Kind) => all.filter((t) => k === 'all' || kindOf(t) === k).length
  const shown = all.filter((t) => (kind === 'all' || kindOf(t) === kind) && (region === 'all' || t.structure?.region === region)
    && (!q.trim() || [t.name, t.hook, t.sound_cue, t.structure?.account, t.structure?.reuse, t.structure?.recipe].join(' ').toLowerCase().includes(q.trim().toLowerCase())))
  const hero = kind === 'all' && region === 'all' && !q ? all.find((t) => t.structure?.type !== 'sound' && videoId(t.source_url)) : undefined
  const picks = all.filter((t) => t !== hero && (t.structure?.class === 'format' || t.structure?.class === 'trend') && t.structure?.reuse).slice(0, 3)
  const last = all.map((t) => t.structure?.scanned_at ?? t.created_at).sort().pop()

  function toBrief(t: Trend) {
    const s = t.structure ?? {}
    const parts = [`Pornim de la trendul „${t.name.slice(0, 90)}”${s.account ? ` (@${s.account})` : ''}.`, s.reuse ? `Cum îl folosim: ${s.reuse}` : '', s.recipe ? `Rețeta: ${s.recipe}` : '', t.hook ? `Hook: ${t.hook}` : '']
    nav('/briefuri/nou', { state: { idea: parts.filter(Boolean).join(' ') } })
  }

  return (
    <>
      {/* Documentarea ține de Trenduri: două file ale aceleiași intrări din meniu */}
      <div className="seg" style={{ marginBottom: 20 }}><NavLink to="/trenduri" end>Trenduri</NavLink><NavLink to="/documentare" end>Documentare</NavLink></div>
      <div className="title-row">
        <div><h1>Trenduri</h1></div>
        {last && <div className="title-actions hide-mobile"><span className="chip-live" style={{ display: 'flex' }}>Scanat {when(last)}</span></div>}
      </div>
      <label className="search"><Icon name="search" size={18} /><input type="search" aria-label="Caută un trend" placeholder="Caută un cont, un format, un hook" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-start' }}>
        <FilterBar value={kind} onChange={setKind} options={[['all', `Toate · ${count('all')}`], ['personaj', `Personaj · ${count('personaj')}`], ['format', `Format · ${count('format')}`], ['trend', `Trend · ${count('trend')}`], ['sound', `Sunete · ${count('sound')}`]]} />
        <FilterBar value={region} onChange={setRegion} options={[['all', 'Peste tot'], ['RO', 'România'], ['INT', 'Internațional']]} />
      </div>

      {hero && (() => {
        const s = hero.structure ?? {}
        const k = kindOf(hero)
        return (
          <section className="card trend-hero">
            <Preview t={hero} big onPlay={setPlay} />
            <div className="trend-hero-body">
              <div className="muted small" style={{ fontWeight: 600 }}>Cel mai bun trend acum</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <span className={`score big score-${scoreTone(s.score)}`}>{s.score ?? '–'}</span>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {k && <span className={`pill pill-${CLASS[k][1]}`}>{CLASS[k][0]}</span>}
                  {s.region && <span className="pill pill-gray">{s.region === 'INT' ? 'Internațional' : 'România'}</span>}
                  {s.potential && <span className="pill pill-gray">{s.potential}</span>}
                </div>
              </div>
              <h2 className="trend-hero-title">{s.reuse ?? hero.name}</h2>
              {s.why && <p className="muted" style={{ fontSize: 14 }}>De ce prinde: {s.why}</p>}
              {s.recipe && <div className="soft" style={{ padding: '10px 14px', fontSize: 13, lineHeight: 1.45 }}><b style={{ display: 'block', fontSize: 12, color: 'var(--muted)', marginBottom: 2 }}>Rețeta</b>{s.recipe}</div>}
              <div style={{ display: 'flex', gap: 10, marginTop: 'auto', flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-primary" onClick={() => toBrief(hero)}>Folosește în brief</button>
                {videoId(hero.source_url) && <button type="button" className="btn btn-secondary" onClick={() => setPlay(videoId(hero.source_url))}>Vezi clipul</button>}
              </div>
            </div>
          </section>
        )
      })()}

      {picks.length > 0 && kind === 'all' && !q && (
        <section className="card tight" style={{ marginBottom: 16 }}>
          <h2 style={{ marginBottom: 4 }}>Propuneri pentru noi</h2>
          <p className="muted small" style={{ marginBottom: 8 }}>Formatele și trendurile cu cel mai mare scor, cu felul în care le putem folosi.</p>
          {picks.map((t) => (
            <div key={t.id} className="row-line" style={{ alignItems: 'flex-start' }}>
              <span className={`score score-${scoreTone(t.structure?.score)}`}>{t.structure?.score ?? '–'}</span>
              <span style={{ flex: '1 1 0', minWidth: 0 }}>
                <b className="one-line" style={{ display: 'block', fontSize: 15 }}>{t.structure?.reuse}</b>
                <span className="muted small one-line" style={{ display: 'block' }}>{CLASS[kindOf(t) ?? 'format'][0]} · @{t.structure?.account} · {t.structure?.region === 'INT' ? 'internațional' : 'România'}</span>
              </span>
              <button type="button" className="btn btn-tint btn-sm" onClick={() => toBrief(t)}>În brief</button>
            </div>
          ))}
        </section>
      )}

      {rows === null ? (
        <div className="clip-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 320px), 1fr))' }}>{[0, 1, 2].map((i) => <div key={i} className="skeleton shimmer" style={{ height: 260 }} />)}</div>
      ) : shown.length === 0 ? (
        <section className="card empty">
          <span className="bubble"><Icon name="bars" size={30} /></span>
          <h2 style={{ fontSize: 20 }}>{rows.length ? 'Niciun trend cu filtrul ăsta' : 'Niciun trend încă'}</h2>
          <p className="muted">Radarul viral scrie aici clipurile care o iau în sus, cu scorul și sursa lor.</p>
        </section>
      ) : (
        <div className="clip-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 320px), 1fr))', alignItems: 'stretch' }}>
          {shown.filter((t) => t !== hero).map((t) => {
            const s = t.structure ?? {}
            const k = kindOf(t)
            const m = s.metrics ?? {}
            return (
              <article key={t.id} className="card trend-card">
                <div style={{ display: 'flex', gap: 12, alignItems: 'stretch' }}>
                  {s.type !== 'sound' && <Preview t={t} onPlay={setPlay} />}
                  <div style={{ flex: '1 1 0', minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 6 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span className={`score score-${scoreTone(s.score)}`} title="Scorul radarului, 0–100">{s.score ?? '–'}</span>
                      <span className="spacer" />
                      {k && <span className={`pill pill-${CLASS[k][1]}`}>{CLASS[k][0]}</span>}
                      {s.region && <span className="pill pill-gray">{s.region}</span>}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div className="one-line" style={{ fontSize: 14, fontWeight: 600 }}>{s.account ? `@${s.account}` : s.accounts?.length ? `${s.accounts.length} conturi` : 'TikTok'}</div>
                      <div className="muted one-line" style={{ fontSize: 12 }}>{[s.potential, s.age_h != null ? `acum ${s.age_h < 48 ? `${Math.round(s.age_h)} h` : `${Math.round(s.age_h / 24)} zile`}` : null].filter(Boolean).join(' · ')}</div>
                    </div>
                  </div>
                </div>
                <div className="trend-name">{t.name || t.sound_cue}</div>
                {s.type !== 'sound' && (
                  <div className="trend-stats">
                    <span><b>{n(m.views)}</b>vizualizări</span>
                    <span><b>{n(m.views_per_hour)}</b>pe oră</span>
                    <span><b>{m.outperformance != null ? `${m.outperformance.toLocaleString('ro-RO', { maximumFractionDigits: 1 })}×` : '–'}</b>peste reper</span>
                  </div>
                )}
                {s.recipe && <div className="soft" style={{ padding: '10px 14px', fontSize: 13, lineHeight: 1.45 }}><b style={{ display: 'block', fontSize: 12, color: 'var(--muted)', marginBottom: 2 }}>Rețeta</b>{s.recipe}</div>}
                {s.reuse && <p style={{ fontSize: 14, color: 'var(--text-2)', lineHeight: 1.45 }}><b>Cum îl folosim: </b>{s.reuse}</p>}
                {!s.recipe && !s.reuse && s.why && <p className="muted small">{s.why}</p>}
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className="one-line muted" style={{ flex: '1 1 0', fontSize: 12 }}>
                    {t.source_url ? <a href={t.source_url} target="_blank" rel="noreferrer" style={{ color: 'inherit' }}>{s.source ?? 'Sursa'} · vezi clipul</a> : s.source ?? 'Fără sursă'}
                  </span>
                  <button type="button" className="btn btn-tint btn-sm" onClick={() => toBrief(t)}>Folosește în brief</button>
                </div>
              </article>
            )
          })}
        </div>
      )}
      {play && (
        <div className="lightbox" role="dialog" aria-label="Clipul TikTok" onClick={() => setPlay(null)} style={{ flexDirection: 'column', gap: 14 }}>
          <iframe title="Clipul TikTok" src={`https://www.tiktok.com/player/v1/${play}?autoplay=1&music_info=1&description=1`} className="tiktok-embed" allow="autoplay; encrypted-media; fullscreen" onClick={(e) => e.stopPropagation()} />
          <a className="btn btn-secondary btn-sm" href={all.find((t) => videoId(t.source_url) === play)?.source_url ?? '#'} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>Deschide pe TikTok</a>
        </div>
      )}
    </>
  )
}
