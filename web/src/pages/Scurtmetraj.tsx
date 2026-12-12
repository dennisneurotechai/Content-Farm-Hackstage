import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { SCRIPT_STEPS, when, type Brief, type Script } from '../lib/data'
import Icon from '../components/Icon'

const fmtDur = (sec: number) => { const m = Math.floor(sec / 60), r = sec % 60; return m ? `${m} min${r ? ` ${r} s` : ''}` : `${r} s` }
const SHORT_PREFIX = 'Scurtmetraj'
const STEP = Object.fromEntries(SCRIPT_STEPS) as Record<string, string>

// Scurtmetraj AI (docs/design/ecrane/Scurtmetraj.dc.html). Fără tabel nou: un scurtmetraj e un brief
// cu tema „Scurtmetraj · durata” (de la 30 s la 10 min), iar scenele lui sunt scripturile acelui brief (propunere în DECISIONS, de confirmat cu Dennis).
export default function Scurtmetraj() {
  const [films, setFilms] = useState<Brief[] | null>(null)
  const [scenes, setScenes] = useState<Script[]>([])
  const [story, setStory] = useState('')
  const [len, setLen] = useState(180)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function load() {
    if (!supabase) return
    const b = await supabase.from('briefs').select('*').ilike('theme', `${SHORT_PREFIX}%`).order('created_at', { ascending: false })
    const list = (b.data as Brief[]) ?? []
    setFilms(list)
    if (list.length) {
      const s = await supabase.from('scripts').select('id, brief_id, status, storyboard, created_at').in('brief_id', list.map((f) => f.id)).order('created_at')
      setScenes((s.data as Script[]) ?? [])
    }
  }
  useEffect(() => { load() }, [])

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!supabase || story.trim().length < 20) return
    setBusy(true)
    setError(null)
    const { error } = await supabase.from('briefs').insert({ subject: story.trim(), goal: 'song', language: 'ro', theme: `${SHORT_PREFIX} · ${fmtDur(len)}` })
    setBusy(false)
    if (error) setError('Nu s-a salvat: ' + error.message)
    else { setStory(''); load() }
  }

  return (
    <>
      <div className="title-row">
        <div><h1>Scurtmetraj</h1></div>
      </div>

      {films === null ? <div className="skeleton" style={{ height: 160, marginBottom: 16 }} /> : films.map((f) => {
        const mine = scenes.filter((s) => s.brief_id === f.id)
        return (
          <section key={f.id} className="card tight" style={{ marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ flex: '1 1 0', minWidth: 0 }}>
                <h2 className="one-line">{f.subject}</h2>
                <div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'nowrap', overflow: 'hidden' }}>
                  <span className="pill pill-blue">{f.theme?.replace(`${SHORT_PREFIX} · `, '')}</span>
                  <span className="pill pill-gray">{mine.length} {mine.length === 1 ? 'scenă' : 'scene'}</span>
                  <span className="pill pill-gray">{when(f.created_at)}</span>
                </div>
              </div>
              <Link to={`/briefuri/${f.id}`} className="btn btn-secondary btn-sm hide-mobile">Storyboard-ul</Link>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 14 }}>
              {mine.length === 0 && <p className="muted small">Scenariul se scrie; scenele apar aici pe rând.</p>}
              {mine.map((s, i) => (
                <Link key={s.id} to={`/briefuri/${f.id}`} className="soft" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', color: 'inherit', textDecoration: 'none' }}>
                  <b style={{ color: 'var(--royal)', width: 18 }}>{i + 1}</b>
                  <span className="one-line" style={{ flex: '1 1 0', fontWeight: 600 }}>{s.storyboard?.title ?? `Scena ${i + 1}`}</span>
                  <span className={`pill pill-${s.status === 'montage' ? 'green' : s.status === 'failed' ? 'red' : 'gray'}`}>{STEP[s.status] ?? s.status}</span>
                </Link>
              ))}
            </div>
          </section>
        )
      })}
      {films?.length === 0 && (
        <section className="card empty" style={{ marginBottom: 16 }}><span className="bubble"><Icon name="play" size={30} /></span><h2 style={{ fontSize: 20 }}>Niciun scurtmetraj încă</h2><p className="muted">Scrie povestea mai jos; sistemul o împarte în scene și le produce ca pe clipuri.</p></section>
      )}

      <form className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }} onSubmit={submit}>
        <h2>Scurtmetraj nou</h2>
        <textarea className="input" rows={4} value={story} onChange={(e) => setStory(e.target.value)} placeholder="Povestea în câteva rânduri: cine, ce vrea, ce îl oprește, cum se termină." />
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <label htmlFor="dur" style={{ fontSize: 14, fontWeight: 700 }}>Durata</label>
          <input id="dur" type="range" className="range" min={30} max={600} step={15} value={len} onChange={(e) => setLen(Number(e.target.value))} aria-valuetext={fmtDur(len)} style={{ flex: '1 1 160px' }} />
          <b style={{ minWidth: 92, fontSize: 15 }}>{fmtDur(len)}</b>
          <span className="spacer" />
          <button type="submit" className="btn btn-primary" disabled={busy || story.trim().length < 20}>{busy ? 'Se trimite…' : 'Scrie storyboard-ul'}</button>
        </div>
        {error && <div className="alert alert-error">{error}</div>}
        <p className="muted small">Același pipeline ca la clipuri, pe scene. Distribuția o adaugi pe pagina brief-ului.</p>
      </form>
    </>
  )
}
