// Pagina Trenduri (radarul viral, ruta /trenduri; docs/17-interfata.md și docs/design/ecrane/Trenduri.dc.html, T4).
// Citește tabela `trends` (ordonată după scor, cu actualizare în timp real) și settings.trend_categories (categoriile bifate);
// scrie doar în settings.trend_categories (bifarea unei categorii) și în `jobs` (un trends.scan la „Scanează acum”).
// Așezarea: PageHeader (titlu, ora scanării, filele Trenduri | Documentare, „Scanează acum”), un singur rând de control
// (categorii, căutare, „Filtre”), apoi „Cel mai bun trend acum” (2/3) lângă „Propuneri pentru noi” (1/3) și grila de trenduri.
// Stilurile grupului: web/src/styles/trenduri.css.
import { useEffect, useState } from 'react'
import { useNavigate, NavLink } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { when } from '../lib/data'
import { useSticky } from '../lib/cache'
import Icon, { type IconName } from '../components/Icon'
import PageHeader from '../components/PageHeader'
import '../styles/trenduri.css'

// Ce scrie trends.scan în `structure` (docs/DECISIONS.md, 16:56 și 17:10, Cristian).
type Struct = {
  type?: 'video' | 'sound'; platform?: string; account?: string; accounts?: string[]
  score?: number; potential?: string; why?: string; class?: 'personaj' | 'format' | 'trend' | null; region?: 'RO' | 'INT' | null
  category?: string; recipe?: string; reuse?: string; cover?: string; thumbnail?: string; hook_type?: string; source?: string; age_h?: number; duration_s?: number; scanned_at?: string
  metrics?: { views?: number; views_per_hour?: number; outperformance?: number; engagement_rate?: number }
}
type Trend = { id: string; name: string; structure: Struct | null; hook: string | null; sound_cue: string | null; source_url: string | null; created_at: string }
type Kind = 'all' | 'personaj' | 'format' | 'trend' | 'sound'
type Region = 'all' | 'RO' | 'INT'
// Categoriile radarului: settings.trend_categories (definiția unică, citită și de worker/src/trend-categories.ts); aici doar le bifăm
type Category = { id: string; label: string; on: boolean; [k: string]: unknown }
const CAT_KEY = 'trend_categories'
const KINDS: [Kind, string, IconName][] = [['all', 'Toate tipurile', 'layers'], ['personaj', 'Personaj', 'user'], ['format', 'Format', 'clip'], ['trend', 'Trend', 'trend'], ['sound', 'Sunete', 'music']]
const REGIONS: [Region, string, IconName][] = [['all', 'Peste tot', 'layers'], ['RO', 'România', 'pin'], ['INT', 'Internațional', 'globe']]
const REGION_LABEL: Record<'RO' | 'INT', string> = { RO: 'România', INT: 'Internațional' }
const PICKS_MAX = 3            // câte propuneri arătăm lângă cel mai bun trend
const SKELETONS = 6            // câte carduri goale arătăm cât se încarcă lista

// Clasa trendului: eticheta și tonul pastilei (albastru personaj, verde format, chihlimbar trend, gri sunet)
const CLASS: Record<string, [string, string]> = { personaj: ['Personaj', 'blue'], format: ['Format', 'green'], trend: ['Trend', 'amber'], sound: ['Sunet', 'gray'] }
// Cifre scurte, în română: 12,4 mii, 1,2 mil.
const n = (v?: number) => (v == null ? '–' : v >= 1e6 ? `${(v / 1e6).toLocaleString('ro-RO', { maximumFractionDigits: 1 })} mil.` : v >= 1e3 ? `${(v / 1e3).toLocaleString('ro-RO', { maximumFractionDigits: 1 })} mii` : String(Math.round(v)))
// Tonul scorului: verde de la 70, albastru de la 45, altfel gri
const scoreTone = (s?: number) => (s == null ? 'gray' : s >= 70 ? 'green' : s >= 45 ? 'blue' : 'gray')
const videoId = (u: string | null) => u?.match(/video\/(\d+)/)?.[1] ?? null
const kindOf = (t: Trend): Exclude<Kind, 'all'> | null => (t.structure?.type === 'sound' ? 'sound' : t.structure?.class ?? null)
// Vârsta clipului, scurt: „acum 5 h” sau „acum 3 zile”
const age = (h?: number) => (h == null ? null : `acum ${h < 48 ? `${Math.round(h)} h` : `${Math.round(h / 24)} zile`}`)
// Sursa clipului, fără prefixul tehnic al radarului („hashtag:”, „cont:”, „căutare:”)
const sourceLabel = (src?: string) => src?.replace(/^(hashtag|cont|căutare|cautare)\s*:\s*/i, '').trim() || null
// Cine a postat: contul, numărul de conturi (la sunete) sau platforma
const owner = (s: Struct) => (s.account ? `@${s.account}` : s.accounts?.length ? `${s.accounts.length} conturi` : 'TikTok')

// Anteprima: miniatura din metadate (structure.cover, când o scrie radarul) sau un fundal cu play; la apăsare, embed-ul TikTok.
// Sunetele n-au clip: aceeași dimensiune, cu iconița de sunet, ca toate cardurile să aibă aceeași formă.
function Preview({ t, big, onPlay }: { t: Trend; big?: boolean; onPlay: (id: string) => void }) {
  const id = videoId(t.source_url)
  const cover = t.structure?.cover ?? t.structure?.thumbnail
  if (t.structure?.type === 'sound') return <span className="tr-sound-thumb" aria-hidden="true"><Icon name="bars" size={22} /></span>
  return (
    <button type="button" className={`trend-thumb${big ? ' big' : ''}`} disabled={!id} onClick={() => id && onPlay(id)} aria-label={`Vezi clipul ${t.structure?.account ? '@' + t.structure.account : ''}`}>
      {cover ? <img src={cover} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" /> : <span className="trend-thumb-bg" />}
      {id && <span className="play-dot"><Icon name="play" size={big ? 22 : 14} /></span>}
      {big && t.structure?.account && <span className="glass-tag tr-thumb-tag">@{t.structure.account}</span>}
    </button>
  )
}

// Pastilele de lângă scor: clasa și regiunea (și potențialul, în hero)
function Tags({ s, k, full }: { s: Struct; k: Exclude<Kind, 'all'> | null; full?: boolean }) {
  return (
    <span className="tr-tags">
      {k && <span className={`pill pill-${CLASS[k][1]}`}>{CLASS[k][0]}</span>}
      {s.region && <span className="pill pill-gray">{full ? REGION_LABEL[s.region] : s.region}</span>}
      {full && s.potential && <span className="pill pill-gray">{s.potential}</span>}
    </span>
  )
}

// Trenduri / radarul viral: din tabela `trends`, ordonate după scor.
export default function Trenduri() {
  const nav = useNavigate()
  const [rows, setRows] = useSticky<Trend[] | null>('trenduri', null)
  const [q, setQ] = useState('')
  const [kind, setKind] = useState<Kind>('all')
  const [region, setRegion] = useState<Region>('all')
  const [play, setPlay] = useState<string | null>(null)
  const [cats, setCats] = useState<Category[]>([])
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [scanning, setScanning] = useState(false)

  // Categoriile bifate: din settings; o schimbare se salvează pe loc și o folosește următoarea scanare
  useEffect(() => {
    supabase?.from('settings').select('value').eq('key', CAT_KEY).maybeSingle().then(({ data }) => {
      try { setCats(JSON.parse((data?.value as string) ?? '[]')) } catch { setCats([]) }
    })
  }, [])
  async function toggleCat(id: string) {
    const next = cats.map((c) => (c.id === id ? { ...c, on: !c.on } : c))
    setCats(next)
    await supabase?.from('settings').update({ value: JSON.stringify(next) }).eq('key', CAT_KEY)   // efect: schimbă sursele scanării următoare
  }
  // „Scanează acum”: un job trends.scan pentru workerul de pe lab (caută doar în categoriile bifate)
  async function scan() {
    if (!supabase) return
    setScanning(true)
    await supabase.from('jobs').insert({ type: 'trends.scan', provider: 'lab', input: {} })   // efect: pornește o scanare plătită pe lab
  }

  // Lista de trenduri: încărcată o dată, apoi reîncărcată la orice schimbare din `trends` (canal în timp real)
  useEffect(() => {
    const sb = supabase
    if (!sb) return
    const load = () => sb.from('trends').select('*').order('created_at', { ascending: false }).limit(300).then(({ data }) => {
      const list = ((data as Trend[]) ?? []).sort((a, b) => (b.structure?.score ?? -1) - (a.structure?.score ?? -1))
      setRows(list)
    })
    load()
    const ch = sb.channel('trends').on('postgres_changes', { event: '*', schema: 'public', table: 'trends' }, () => load()).subscribe()
    return () => { sb.removeChannel(ch) }
  }, [])

  // Doar clipurile din categoriile bifate; sunetele (fără categorie) rămân; rândurile vechi, fără categorie, nu mai apar
  const onCats = new Set(cats.filter((c) => c.on).map((c) => c.id))
  // Doar ultima scanare, pe fiecare tip și categorie (clip / sunet × muzică, comedie...): trendurile vechi, negăsite din nou,
  // nu mai apar (Cristian, 13 dec 00:05); o categorie lipsă din ultima scanare își păstrează scanarea ei cea mai recentă
  const keyOf = (t: Trend) => `${t.structure?.type ?? 'video'}|${t.structure?.category ?? ''}`
  const lastScan: Record<string, string> = {}
  for (const t of rows ?? []) { const k = keyOf(t), s = t.structure?.scanned_at ?? ''; if (s > (lastScan[k] ?? '')) lastScan[k] = s }
  const fresh = (rows ?? []).filter((t) => !lastScan[keyOf(t)] || (t.structure?.scanned_at ?? '') === lastScan[keyOf(t)])
  const all = fresh.filter((t) => !cats.length || t.structure?.type === 'sound' || onCats.has(t.structure?.category ?? ''))
  const count = (k: Kind) => all.filter((t) => k === 'all' || kindOf(t) === k).length
  const shown = all.filter((t) => (kind === 'all' || kindOf(t) === kind) && (region === 'all' || t.structure?.region === region)
    && (!q.trim() || [t.name, t.hook, t.sound_cue, t.structure?.account, t.structure?.reuse, t.structure?.recipe].join(' ').toLowerCase().includes(q.trim().toLowerCase())))
  // Cel mai bun trend: întâi cel mai bun din România (publicul nostru), apoi oricare
  const heroable = (t: Trend) => t.structure?.type !== 'sound' && !!videoId(t.source_url)
  const hero = kind === 'all' && region === 'all' && !q ? all.find((t) => heroable(t) && t.structure?.region === 'RO') ?? all.find(heroable) : undefined
  const picks = kind === 'all' && !q ? all.filter((t) => t !== hero && (t.structure?.class === 'format' || t.structure?.class === 'trend') && t.structure?.reuse).slice(0, PICKS_MAX) : []
  const grid = shown.filter((t) => t !== hero)
  const last = all.map((t) => t.structure?.scanned_at ?? t.created_at).sort().pop()
  const filtered = kind !== 'all' || region !== 'all'
  const filterLabel = [kind !== 'all' ? KINDS.find((k) => k[0] === kind)?.[1] : '', region !== 'all' ? REGIONS.find((r) => r[0] === region)?.[1] : ''].filter(Boolean).join(', ')

  // „Folosește în brief”: deschide brief-ul nou cu ideea scrisă din trend
  function toBrief(t: Trend) {
    const s = t.structure ?? {}
    const parts = [`Pornim de la trendul „${t.name.slice(0, 90)}”${s.account ? ` (@${s.account})` : ''}.`, s.reuse ? `Cum îl folosim: ${s.reuse}` : '', s.recipe ? `Rețeta: ${s.recipe}` : '', t.hook ? `Hook: ${t.hook}` : '']
    nav('/briefuri/nou', { state: { idea: parts.filter(Boolean).join(' ') } })
  }

  return (
    <>
      <PageHeader
        title="Trenduri"
        subtitle="Clipurile care o iau în sus acum, din categoriile bifate, cu rețeta și felul în care le putem folosi."
        meta={last ? `Scanat ${when(last)}` : 'Nicio scanare încă'}
        tabs={<nav className="tabs" aria-label="Secțiunea Trenduri"><NavLink to="/trenduri" end>Trenduri</NavLink><NavLink to="/documentare" end>Documentare</NavLink></nav>}
        actions={<button type="button" className="btn btn-secondary btn-sm tr-scan" disabled={scanning} onClick={scan}><Icon name="trend" size={16} />{scanning ? 'Se scanează…' : <>Scanează<span className="tr-hide-m"> acum</span></>}</button>}
      />

      {/* Rândul unic de control: categoriile în stânga (pe telefon, în meniul Filtre), căutarea și „Filtre” în dreapta */}
      <div className="tr-bar">
        <div className="tr-cats" role="group" aria-label="Categorii">
          {cats.map((c) => <button key={c.id} type="button" className={`cat-chip${c.on ? ' on' : ''}`} aria-pressed={c.on} onClick={() => toggleCat(c.id)}>{c.on && <Icon name="check" size={14} />}{c.label}</button>)}
        </div>
        <div className="tr-tools">
          <label className="search compact"><Icon name="search" size={16} /><input type="search" aria-label="Caută un trend" placeholder="Caută" value={q} onChange={(e) => setQ(e.target.value)} /></label>
          <div className="tr-filter">
            <button type="button" className={`filter-btn${filtered ? ' active' : ''}`} aria-haspopup="menu" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(!filtersOpen)}>
              <Icon name="filter" size={16} /><span className="one-line tr-filter-text">{filtered ? `Filtre · ${filterLabel}` : 'Filtre'}</span>
            </button>
            {filtersOpen && (
              <>
                <div className="menu-back" onClick={() => setFiltersOpen(false)} />
                <div className="menu tr-menu" role="menu">
                  {/* Pe telefon categoriile stau aici, nu pe rânduri de pastile */}
                  <div className="tr-menu-cats">
                    <div className="menu-label">Categorii</div>
                    {cats.map((c) => <button key={c.id} type="button" role="menuitemcheckbox" aria-checked={c.on} className={`menu-item${c.on ? ' on' : ''}`} onClick={() => toggleCat(c.id)}><span className="tr-check">{c.on && <Icon name="check" size={14} />}</span>{c.label}</button>)}
                  </div>
                  <div className="menu-label">Tipul</div>
                  {KINDS.map(([k, l, ic]) => <button key={k} type="button" role="menuitemradio" aria-checked={kind === k} className={`menu-item${kind === k ? ' on' : ''}`} onClick={() => setKind(k)}><span className="tr-check">{kind === k && <Icon name="check" size={14} />}</span><Icon name={ic} size={16} />{l}{k !== 'all' && <span className="tr-count">{count(k)}</span>}</button>)}
                  <div className="menu-label">Regiunea</div>
                  {REGIONS.map(([r, l, ic]) => <button key={r} type="button" role="menuitemradio" aria-checked={region === r} className={`menu-item${region === r ? ' on' : ''}`} onClick={() => setRegion(r)}><span className="tr-check">{region === r && <Icon name="check" size={14} />}</span><Icon name={ic} size={16} />{l}</button>)}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Primul ecran: cel mai bun trend (2/3) și propunerile (1/3); fiecare ia tot rândul când lipsește celălalt */}
      {(hero || picks.length > 0) && (
        <div className={`tr-top${hero && picks.length ? '' : ' single'}`}>
          {hero && (() => {
            const s = hero.structure ?? {}
            const vid = videoId(hero.source_url)
            return (
              <section className="card tr-hero" aria-labelledby="tr-hero-title">
                <div className="tr-hero-media"><Preview t={hero} big onPlay={setPlay} /></div>
                <div className="tr-hero-head">
                  <span className="tr-eyebrow">Cel mai bun trend acum</span>
                  <div className="tr-hero-score">
                    <span className={`score big score-${scoreTone(s.score)}`} title="Scorul radarului, 0–100">{s.score ?? '–'}</span>
                    <span className="tr-hero-who">
                      <b className="one-line">{owner(s)}</b>
                      <span className="one-line">{[s.platform ?? 'TikTok', age(s.age_h)].filter(Boolean).join(' · ')}</span>
                    </span>
                  </div>
                  <Tags s={s} k={kindOf(hero)} full />
                </div>
                <div className="tr-hero-body">
                  <h2 id="tr-hero-title" className="tr-hero-title">{s.reuse ?? hero.name}</h2>
                  {s.why && <p className="tr-hero-why"><b>De ce prinde:</b> {s.why}</p>}
                  {s.recipe && <div className="tr-recipe"><span className="tr-label">Rețeta</span><p>{s.recipe}</p></div>}
                  <div className="tr-hero-actions">
                    {vid && <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPlay(vid)}><Icon name="play" size={16} />Vezi clipul</button>}
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => toBrief(hero)}><Icon name="arrow" size={16} />Folosește în brief</button>
                  </div>
                </div>
              </section>
            )
          })()}

          {picks.length > 0 && (
            <section className="card tr-picks" aria-labelledby="tr-picks-title">
              <h2 id="tr-picks-title">Propuneri pentru noi</h2>
              <p className="tr-picks-sub">Formatele cu cel mai mare scor, cu felul în care le putem folosi.</p>
              <ul className="tr-pick-list">
                {picks.map((t) => {
                  const s = t.structure ?? {}
                  return (
                    <li key={t.id}>
                      {/* Tot rândul duce la brief: țintă mare de atingere, fără butoane mici înghesuite */}
                      <button type="button" className="tr-pick" onClick={() => toBrief(t)} aria-label={`Folosește în brief: ${s.reuse}`}>
                        <span className={`score score-${scoreTone(s.score)}`}>{s.score ?? '–'}</span>
                        <span className="tr-pick-body">
                          <span className="tr-pick-title">{s.reuse}</span>
                          <span className="tr-pick-meta one-line">{[CLASS[kindOf(t) ?? 'format'][0], s.account ? `@${s.account}` : null, s.region ? REGION_LABEL[s.region] : null].filter(Boolean).join(' · ')}</span>
                          <span className="tr-pick-cta">Folosește în brief <Icon name="chev" size={14} /></span>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          )}
        </div>
      )}

      {/* Grila: toate trendurile filtrate, carduri de aceeași înălțime */}
      {rows === null ? (
        <div className="tr-grid" aria-busy="true">{Array.from({ length: SKELETONS }, (_, i) => <div key={i} className="skeleton shimmer tr-skeleton" />)}</div>
      ) : grid.length === 0 && !hero ? (
        <section className="card empty">
          <span className="bubble"><Icon name="trend" size={30} /></span>
          <h2 className="tr-empty-title">{rows.length ? 'Niciun trend cu filtrele alese' : 'Niciun trend încă'}</h2>
          <p className="muted">{!rows.length && !onCats.size ? 'Bifează cel puțin o categorie, apoi apasă „Scanează acum”.' : rows.length ? 'Schimbă căutarea, tipul sau regiunea ca să vezi mai multe.' : 'Radarul aduce aici clipurile care o iau în sus din categoriile bifate. Apasă „Scanează acum”.'}</p>
        </section>
      ) : grid.length > 0 && (
        <section aria-labelledby="tr-grid-title">
          <div className="tr-section-head">
            <h2 id="tr-grid-title">{hero ? 'Celelalte trenduri' : 'Trenduri'}</h2>
            <span className="tr-section-count">{grid.length}</span>
          </div>
          <div className="tr-grid">
            {grid.map((t) => {
              const s = t.structure ?? {}
              const m = s.metrics ?? {}
              return (
                <article key={t.id} className="card tr-card">
                  {/* Antetul cardului: anteprima fixă, scorul cu clasa, contul și vârsta */}
                  <div className="tr-card-head">
                    <Preview t={t} onPlay={setPlay} />
                    <div className="tr-card-id">
                      <div className="tr-card-score">
                        <span className={`score score-${scoreTone(s.score)}`} title="Scorul radarului, 0–100">{s.score ?? '–'}</span>
                        <Tags s={s} k={kindOf(t)} />
                      </div>
                      <b className="one-line tr-card-owner">{owner(s)}</b>
                      <span className="one-line tr-card-age">{[s.potential, age(s.age_h)].filter(Boolean).join(' · ') || ' '}</span>
                    </div>
                  </div>
                  <h3 className="tr-card-title">{t.name || t.sound_cue}</h3>
                  {s.type !== 'sound' && (
                    <div className="trend-stats">
                      <span><b>{n(m.views)}</b>vizualizări</span>
                      <span><b>{n(m.views_per_hour)}</b>pe oră</span>
                      <span><b>{m.outperformance != null ? `${m.outperformance.toLocaleString('ro-RO', { maximumFractionDigits: 1 })}×` : '–'}</b>peste reper</span>
                    </div>
                  )}
                  {s.recipe ? <div className="tr-recipe"><span className="tr-label">Rețeta</span><p>{s.recipe}</p></div>
                    : s.why ? <p className="tr-card-why">{s.why}</p> : null}
                  {s.reuse && <p className="tr-card-reuse"><b>Cum îl folosim:</b> {s.reuse}</p>}
                  {/* Rândul de jos, lipit de bază: sursa și acțiunea */}
                  <div className="tr-card-foot">
                    {t.source_url ? <a className="one-line tr-source" href={t.source_url} target="_blank" rel="noreferrer">{sourceLabel(s.source) ? `Găsit prin ${sourceLabel(s.source)}` : 'Vezi sursa'}</a> : <span className="one-line tr-source">{sourceLabel(s.source) ? `Găsit prin ${sourceLabel(s.source)}` : 'Fără sursă'}</span>}
                    <button type="button" className="btn btn-tint btn-sm" onClick={() => toBrief(t)}><Icon name="arrow" size={16} />Folosește în brief</button>
                  </div>
                </article>
              )
            })}
          </div>
        </section>
      )}

      {/* Clipul TikTok, pe tot ecranul */}
      {play && (
        <div className="lightbox tr-lightbox" role="dialog" aria-label="Clipul TikTok" onClick={() => setPlay(null)}>
          <iframe title="Clipul TikTok" src={`https://www.tiktok.com/player/v1/${play}?autoplay=1&music_info=1&description=1`} className="tiktok-embed" allow="autoplay; encrypted-media; fullscreen" onClick={(e) => e.stopPropagation()} />
          <a className="btn btn-secondary btn-sm" href={all.find((t) => videoId(t.source_url) === play)?.source_url ?? '#'} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}><Icon name="external" size={16} />Deschide pe TikTok</a>
        </div>
      )}
    </>
  )
}
