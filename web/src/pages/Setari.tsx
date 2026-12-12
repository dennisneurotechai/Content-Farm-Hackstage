import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { TOASTS } from '../lib/notify'
import { money, platformLabel, when } from '../lib/data'

const MODELS: [string, string, string][] = [
  ['Calitatea', 'Ciornă: Veo 3.1 Fast · Final: Seedance 2.5 sau Veo 3.1', 'Pe cadru'],
  ['Imaginile', 'Motorul nostru (Z-Image); oamenii pe Nano Banana Pro', 'Automat'],
  ['Avatarul', 'Pachetul de 4 planșe la calitate maximă', '~1,1 $'],
]
const RULES: [string, string][] = [
  ['Eticheta AI pe tot ce generăm', 'Mereu'],
  ['Chip și voce reale doar cu acord', 'Mereu'],
  ['Muzica doar din materialele organizatorilor', 'Mereu'],
  ['Fără date personale reale în tool-uri AI', 'Mereu'],
]

type LastPost = { platform: string; status: string; posted_at: string | null; created_at: string }

// Setările (docs/design/ecrane/Setari.dc.html): contul, echipa, conturile de publicare, bugetul, modelele, notificările, regulile.
// Cheile API nu apar și nu se cer aici: stau în secretele Supabase și pe lab.
export default function Setari() {
  const { session } = useAuth()
  const [today, setToday] = useState<number | null>(null)
  const [budget, setBudget] = useState<number | null>(null)
  const [last, setLast] = useState<LastPost[]>([])
  const [toasts, setToasts] = useState(localStorage.getItem(TOASTS) !== 'off')

  useEffect(() => {
    if (!supabase) return
    const start = new Date()
    start.setHours(0, 0, 0, 0)
    Promise.all([
      supabase.from('jobs').select('cost_usd').gte('created_at', start.toISOString()).not('cost_usd', 'is', null),
      supabase.from('settings').select('key, value').eq('key', 'daily_budget_usd').maybeSingle(),
      supabase.from('posts').select('platform, status, posted_at, created_at').order('created_at', { ascending: false }).limit(20),
    ]).then(([j, s, p]) => {
      setToday(((j.data as { cost_usd: number }[]) ?? []).reduce((t, x) => t + Number(x.cost_usd), 0))
      const v = (s.data as { value: string } | null)?.value
      setBudget(v ? Number(v) : null)
      setLast((p.data as LastPost[]) ?? [])
    })
  }, [])

  const lastOn = (pl: string) => last.find((x) => x.platform === pl)
  const toggleToasts = () => { const on = !toasts; localStorage.setItem(TOASTS, on ? 'on' : 'off'); setToasts(on) }
  const pct = budget && today != null ? Math.min(100, Math.round((today / budget) * 100)) : null

  return (
    <>
      <div className="title-row">
        <div>
          <h1>Setări</h1>
          <p>Contul, echipa, publicarea, bugetul, modelele, notificările și regulile.</p>
        </div>
      </div>

      <div className="cols">
        <div className="col-main" style={{ gap: 16 }}>
          <section className="card tight">
            <h2 style={{ marginBottom: 4 }}>Contul</h2>
            <div className="row-line"><span className="muted" style={{ flexGrow: 1 }}>Email</span><b>{session?.user.email}</b></div>
            <div className="row-line"><span className="muted" style={{ flexGrow: 1 }}>Ultima intrare</span><b>{session?.user.last_sign_in_at ? when(session.user.last_sign_in_at) : '–'}</b></div>
            <div className="row-line"><span style={{ flexGrow: 1 }} /><button type="button" className="btn btn-secondary btn-sm" style={{ color: '#b3361f' }} onClick={() => supabase?.auth.signOut()}>Ieși din cont</button></div>
          </section>

          <section className="card tight">
            <h2 style={{ marginBottom: 4 }}>Echipa</h2>
            {[['Creierul și producția', 'pipeline, engine'], ['Montaj și publicare', 'montage, publish, worker'], ['Interfața', 'web'], ['Organizare și juriu', 'fără cod']].map(([a, b]) => (
              <div key={a} className="row-line"><span style={{ flexGrow: 1 }}><b style={{ fontSize: 15 }}>{a}</b><span className="muted small" style={{ display: 'block' }}>{b}</span></span></div>
            ))}
            <p className="muted small" style={{ marginTop: 8 }}>Conturile noi le face un administrator în Supabase Auth; înscrierile publice sunt oprite.</p>
          </section>

          <section className="card tight">
            <h2 style={{ marginBottom: 4 }}>Conturi de publicare</h2>
            {[['instagram', 'neurotech.group, prin Blotato; postarea e publică'], ['tiktok', 'Prin Blotato; privat cât durează probele']].map(([pl, note]) => {
              const p = lastOn(pl)
              return (
                <div key={pl} className="row-line">
                  <span style={{ flexGrow: 1 }}><b style={{ fontSize: 15 }}>{platformLabel(pl)}</b><span className="muted small" style={{ display: 'block' }}>{note}</span></span>
                  <span className="muted small">{p ? `ultima: ${when(p.posted_at ?? p.created_at)}` : 'nicio postare'}</span>
                </div>
              )
            })}
            <p className="muted small" style={{ marginTop: 8 }}>Cheile API stau doar în secretele Supabase și pe lab. Interfața nu le arată și nu le cere.</p>
          </section>
        </div>

        <aside className="col-side" style={{ gap: 16 }}>
          <section className="card tight">
            <h2>Costul de azi</h2>
            <div style={{ fontSize: 32, fontWeight: 600, margin: '8px 0', letterSpacing: '-0.02em' }}>{money(today)}</div>
            {pct != null ? (
              <>
                <div style={{ height: 8, borderRadius: 999, background: 'rgba(7,11,30,0.06)' }}><div style={{ height: 8, borderRadius: 999, width: `${pct}%`, background: pct >= 90 ? '#c93b22' : 'var(--royal)' }} /></div>
                <p className="muted small" style={{ marginTop: 8 }}>{pct}% din plafonul de {money(budget)} pe zi.</p>
              </>
            ) : <p className="muted small">Plafonul pe zi nu e setat (cheia <code>daily_budget_usd</code> din tabela settings).</p>}
            <Link to="/joburi" className="btn btn-secondary btn-sm" style={{ marginTop: 12 }}>Vezi joburile</Link>
          </section>

          <section className="card tight">
            <h2 style={{ marginBottom: 4 }}>Modelele</h2>
            {MODELS.map(([a, b, c]) => (
              <div key={a} className="row-line"><span style={{ flex: '1 1 0', minWidth: 0 }}><b style={{ fontSize: 15 }}>{a}</b><span className="muted small" style={{ display: 'block' }}>{b}</span></span><span className="pill pill-gray">{c}</span></div>
            ))}
            <p className="muted small" style={{ marginTop: 8 }}>Ruta pe cadru o alege pipeline-ul; costul real apare în Joburi.</p>
          </section>

          <section className="card tight">
            <h2 style={{ marginBottom: 4 }}>Notificări</h2>
            <div className="row-line">
              <span style={{ flexGrow: 1 }}><b style={{ fontSize: 15 }}>Mesaje scurte în colț</b><span className="muted small" style={{ display: 'block' }}>Clip montat, storyboard gata, job eșuat</span></span>
              <button type="button" role="switch" aria-checked={toasts} aria-label="Mesaje scurte" onClick={toggleToasts} className="switch" data-on={toasts}><span /></button>
            </div>
            <p className="muted small" style={{ marginTop: 8 }}>Setarea rămâne doar pe acest dispozitiv.</p>
          </section>

          <section className="card tight">
            <h2 style={{ marginBottom: 4 }}>Regulile</h2>
            {RULES.map(([a, c]) => (
              <div key={a} className="row-line"><span style={{ flex: '1 1 0', minWidth: 0, fontSize: 14 }}>{a}</span><span className="pill pill-green">{c}</span></div>
            ))}
          </section>
        </aside>
      </div>
    </>
  )
}
