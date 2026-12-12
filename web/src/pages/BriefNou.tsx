import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { initialsOf, type Avatar, type CastItem, type Presence } from '../lib/data'

const PRESENCE: [Presence, string][] = [['all', 'În toate cadrele'], ['occasional', 'Ocazional'], ['once', 'O dată']]
const STEPS = ['Brief creativ, de aprobat', 'Storyboard, aprobat pe cadre', 'Cadre-cheie, video cu voce', 'Montaj și variante, în Clipuri']

// Brief nou (docs/design/ecrane/Main.dc.html): ideea scrisă liber, scopul, limba, tema, distribuția.
// Scrie un rând în `briefs` cu status 'new'; pipeline-ul lui Dennis îl ia de acolo.
export default function BriefNou() {
  const nav = useNavigate()
  const loc = useLocation()
  const [idea, setIdea] = useState(() => (loc.state as { idea?: string } | null)?.idea ?? '')
  const [goal, setGoal] = useState<'song' | 'tickets'>('song')
  const [ticketUrl, setTicketUrl] = useState('')
  const [language, setLanguage] = useState('ro')
  const [theme, setTheme] = useState('')
  const [cast, setCast] = useState<CastItem[]>([])
  const [avatars, setAvatars] = useState<Avatar[]>([])
  const [picker, setPicker] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    supabase?.from('avatars').select('id, name, kind, consent').order('created_at').then(({ data }) => setAvatars((data as Avatar[]) ?? []))
  }, [])

  const byId = new Map(avatars.map((a) => [a.id, a]))
  const free = avatars.filter((a) => !cast.some((c) => c.avatar_id === a.id))
  const update = (i: number, patch: Partial<CastItem>) => setCast(cast.map((c, j) => (j === i ? { ...c, ...patch } : c)))

  const ticketOk = goal === 'song' || /^https?:\/\/\S+$/.test(ticketUrl.trim())
  const canSubmit = idea.trim().length >= 10 && ticketOk && !busy

  async function submit(e?: FormEvent) {
    e?.preventDefault()
    if (!supabase || !canSubmit) return
    setBusy(true)
    setError(null)
    const { error } = await supabase.from('briefs').insert({
      subject: idea.trim(),
      goal,
      ticket_url: goal === 'tickets' ? ticketUrl.trim() : null,
      language,
      theme: theme.trim() || null,
      cast: cast.map((c) => ({ ...c, role: c.role.trim(), role_reference: c.role_reference.trim() })),
    })
    setBusy(false)
    if (error) setError('Nu s-a salvat: ' + error.message)
    else nav('/briefuri', { state: { created: true } })
  }

  return (
    <form onSubmit={submit}>
      <div className="title-row">
        <div>
          <h1>Brief nou</h1>
          <p>Scrie ideea cum îți vine. Sistemul o transformă într-un brief creativ complet, iar tu doar îl aprobi.</p>
        </div>
        <div className="title-actions"><button type="submit" className="btn btn-primary" disabled={!canSubmit}>{busy ? 'Se trimite…' : 'Pornește'}</button></div>
      </div>
      {error && <div className="alert alert-error" style={{ marginBottom: 16 }}>{error}</div>}

      <div className="cols">
        <div className="col-main">
          <section className="card">
            <label className="label" htmlFor="idea">Ideea</label>
            <textarea id="idea" className="input" rows={5} value={idea} onChange={(e) => setIdea(e.target.value)}
              placeholder="Un clip în care Deținutul 1 evadează din celulă cu planul tatuat pe corp și ajunge la Beach, Please!" />
            <p className="muted small" style={{ marginTop: 10 }}>Fără prompturi. Dacă lipsește ceva esențial, sistemul te întreabă.</p>
          </section>

          <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div>
              <div className="label">Scopul</div>
              <div className="seg on-white">
                <button type="button" className={goal === 'song' ? 'on' : ''} onClick={() => setGoal('song')}>Lansare de piesă</button>
                <button type="button" className={goal === 'tickets' ? 'on' : ''} onClick={() => setGoal('tickets')}>Vânzare de bilete</button>
              </div>
            </div>
            {goal === 'tickets' && (
              <div className="fade-in">
                <label className="label" htmlFor="ticket">Linkul de bilet</label>
                <input id="ticket" className="input" type="url" value={ticketUrl} onChange={(e) => setTicketUrl(e.target.value)} placeholder="https://bilete.exemplu.ro/beach-please" />
              </div>
            )}
            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
              <div style={{ flex: '1 1 220px' }}>
                <label className="label" htmlFor="lang">Limba</label>
                <select id="lang" className="input" value={language} onChange={(e) => setLanguage(e.target.value)}>
                  <option value="ro">Română</option>
                  <option value="en">Engleză</option>
                </select>
              </div>
              <div style={{ flex: '2 1 320px' }}>
                <label className="label" htmlFor="theme">Tema <span className="muted" style={{ fontWeight: 400 }}>(opțional)</span></label>
                <input id="theme" className="input" value={theme} onChange={(e) => setTheme(e.target.value)} placeholder="evadare din închisoare" />
              </div>
            </div>
          </section>

          <section className="card">
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
              <div style={{ flexGrow: 1 }}>
                <h2 style={{ fontSize: 15 }}>Distribuția</h2>
                <div className="muted small" style={{ marginTop: 2 }}>Cine apare, ce rol are și cât apare.</div>
              </div>
              <button type="button" className="btn btn-tint btn-sm" onClick={() => setPicker(!picker)}>+ Avatar</button>
            </div>

            {picker && (
              <div className="soft fade-in" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', padding: 12, marginBottom: 16 }}>
                {free.map((a) => (
                  <button key={a.id} type="button" className="user-pill"
                    onClick={() => { setCast([...cast, { avatar_id: a.id, role: '', role_reference: '', presence: cast.length ? 'occasional' : 'all' }]); setPicker(false) }}>
                    <span className="initials" style={{ width: 28, height: 28, fontSize: 11 }}>{initialsOf(a.name)}</span>{a.name}
                  </button>
                ))}
                {free.length === 0 && <span className="muted small" style={{ padding: '8px 6px' }}>{avatars.length ? 'Toate avatarele sunt deja în distribuție.' : 'Nu există avatare încă.'}</span>}
                <Link to="/avatare" className="btn btn-primary btn-sm">Avatar nou</Link>
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {cast.map((c, i) => {
                const a = byId.get(c.avatar_id)
                return (
                  <div key={c.avatar_id} className="soft on-soft" style={{ display: 'flex', gap: 16, padding: 16, alignItems: 'flex-start' }}>
                    <span className="initials" style={{ width: 44, height: 44, fontSize: 13 }}>{initialsOf(a?.name ?? '?')}</span>
                    <div style={{ flexGrow: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 16, fontWeight: 600, flexGrow: 1 }}>{a?.name}</span>
                        <div className="seg small" style={{ background: '#fff' }}>
                          {PRESENCE.map(([p, l]) => (
                            <button key={p} type="button" className={c.presence === p ? 'on' : ''} onClick={() => update(i, { presence: p })}>{l}</button>
                          ))}
                        </div>
                        <button type="button" className="btn btn-secondary btn-sm" style={{ padding: '6px 12px' }} onClick={() => setCast(cast.filter((_, j) => j !== i))}>Scoate</button>
                      </div>
                      <input className="input" aria-label="Rolul" value={c.role} onChange={(e) => update(i, { role: e.target.value })} placeholder="Rolul în poveste" />
                      <input className="input" aria-label="Referința de rol" value={c.role_reference} onChange={(e) => update(i, { role_reference: e.target.value })}
                        placeholder="Referință de rol, doar internă: „calm, genial, are tot planul tatuat pe corp”" />
                    </div>
                  </div>
                )
              })}
              {cast.length === 0 && <p className="muted small">Fără avatare, sistemul inventează personajele din idee.</p>}
            </div>
            <p className="muted small" style={{ marginTop: 12 }}>Referința de rol nu apare niciodată în clip, subtitrări sau descrierea postării.</p>
          </section>
        </div>

        <aside className="col-side">
          <section className="card tight">
            <h2 style={{ fontSize: 15, marginBottom: 14 }}>Ce urmează după ce pornești</h2>
            <ol style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 12, fontSize: 14 }}>
              {STEPS.map((s, i) => (
                <li key={s} style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                  <span className="pill pill-blue" style={{ width: 26, height: 26, padding: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 13 }}>{i + 1}</span>{s}
                </li>
              ))}
            </ol>
          </section>
          <p className="muted" style={{ fontSize: 12, margin: '0 8px' }}>Tot conținutul generat cu AI se etichetează la publicare. Doar date fictive.</p>
        </aside>
      </div>
    </form>
  )
}
