// Pagina /scurtmetraj, deschisă din „+ Creează”: formularul de scurtmetraj și lista celor existente.
// Citește briefs (tema „Scurtmetraj…”) și scripts; scrie un rând nou în briefs.
import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { SCRIPT_STEPS, when, type Brief, type Script } from '../lib/data'
import PageHeader from '../components/PageHeader'
import { NextSteps } from './BriefNou'
import '../styles/briefuri.css'
import Icon from '../components/Icon'

const fmtDur = (sec: number) => { const m = Math.floor(sec / 60), r = sec % 60; return m ? `${m} min${r ? ` ${r} s` : ''}` : `${r} s` }
const SHORT_PREFIX = 'Scurtmetraj'
const STEP = Object.fromEntries(SCRIPT_STEPS) as Record<string, string>
// Pașii din coloana laterală, în ordinea în care se întâmplă după trimitere.
const STEPS = ['Povestea, împărțită în scene', 'Storyboard-ul fiecărei scene, de aprobat', 'Cadrele-cheie și video cu voce', 'Montajul scenelor, în Clipuri']

// Scurtmetraj AI: formularul în coloana principală, scurtmetrajele existente sub el, pașii în coloana laterală (docs/17-interfata.md).
// Fără tabel nou: un scurtmetraj e un brief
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

  const canSubmit = !busy && story.trim().length >= 20

  return (
    <>
      <PageHeader title="Scurtmetraj" subtitle="Scrii povestea și alegi durata; sistemul o împarte în scene și le produce ca pe clipuri." />

      <div className="bf-layout">
        <div className="bf-main">
          {/* Formularul: povestea, durata, butonul principal la final. Scrie un brief cu tema „Scurtmetraj · durata”. */}
          <form className="card bf-fields" onSubmit={submit}>
            <div>
              <label className="label" htmlFor="story">Povestea</label>
              <textarea id="story" className="input" rows={5} value={story} onChange={(e) => setStory(e.target.value)} placeholder="Povestea în câteva rânduri: cine, ce vrea, ce îl oprește, cum se termină." />
              <p className="bf-help">Distribuția o adaugi după aceea, pe pagina brief-ului.</p>
            </div>
            <div>
              <label className="label" htmlFor="dur">Durata</label>
              <div className="bf-range">
                <input id="dur" type="range" className="range" min={30} max={600} step={15} value={len} onChange={(e) => setLen(Number(e.target.value))} aria-valuetext={fmtDur(len)} />
                <b>{fmtDur(len)}</b>
              </div>
            </div>
            {error && <div className="alert alert-error">{error}</div>}
            <div className="bf-submit">
              <p>{story.trim().length < 20 ? 'Scrie povestea în cel puțin o frază întreagă.' : 'Gata de pornit.'}</p>
              <button type="submit" className="btn btn-primary" disabled={!canSubmit}><Icon name="sparkle" size={16} />{busy ? 'Se trimite…' : 'Scrie storyboard-ul'}</button>
            </div>
          </form>

          {/* Scurtmetrajele existente, cu scenele lor; fără listă când nu există niciunul. */}
          {films === null ? <div className="skeleton bf-skel" /> : films.length > 0 && (
            <>
              <div className="bf-sec-head"><div><h2>Scurtmetrajele tale</h2></div></div>
              {films.map((f) => {
                const mine = scenes.filter((s) => s.brief_id === f.id)
                return (
                  <section key={f.id} className="card tight">
                    <div className="bf-film-head">
                      <div>
                        <h2 className="one-line">{f.subject}</h2>
                        <div className="bf-pills">
                          <span className="pill pill-blue">{f.theme?.replace(`${SHORT_PREFIX} · `, '')}</span>
                          <span className="pill pill-gray">{mine.length} {mine.length === 1 ? 'scenă' : 'scene'}</span>
                          <span className="pill pill-gray">{when(f.created_at)}</span>
                        </div>
                      </div>
                      <Link to={`/briefuri/${f.id}`} className="btn btn-secondary btn-sm hide-mobile"><Icon name="eye" size={16} />Deschide</Link>
                    </div>
                    <div className="bf-scenes">
                      {mine.length === 0 && <p className="muted small">Scenariul se scrie; scenele apar aici pe rând.</p>}
                      {mine.map((s, i) => (
                        <Link key={s.id} to={`/briefuri/${f.id}`} className="soft bf-scene">
                          <b>{i + 1}</b>
                          <span className="one-line">{s.storyboard?.title ?? `Scena ${i + 1}`}</span>
                          <span className={`pill pill-${s.status === 'montage' ? 'green' : s.status === 'failed' ? 'red' : 'gray'}`}>{STEP[s.status] ?? s.status}</span>
                        </Link>
                      ))}
                    </div>
                  </section>
                )
              })}
            </>
          )}
        </div>

        <aside className="bf-side">
          <NextSteps steps={STEPS} />
        </aside>
      </div>
    </>
  )
}
