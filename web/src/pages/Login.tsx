import { useState, type FormEvent } from 'react'
import Logo from '../components/Logo'
import { supabase } from '../lib/supabase'

type Msg = { kind: 'error' | 'ok'; text: string } | null

// Login echipă: email + parolă sau link pe email. Înscrierile publice sunt oprite în Supabase.
export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<Msg>(null)

  async function withPassword(e: FormEvent) {
    e.preventDefault()
    if (!supabase) return
    setBusy(true)
    setMsg(null)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setBusy(false)
    if (error) setMsg({ kind: 'error', text: /invalid/i.test(error.message) ? 'Emailul sau parola nu se potrivesc.' : 'Nu am putut intra. Încearcă din nou.' })
  }

  async function withLink() {
    if (!supabase) return
    if (!email.trim()) {
      setMsg({ kind: 'error', text: 'Scrie întâi emailul.' })
      return
    }
    setBusy(true)
    setMsg(null)
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { shouldCreateUser: false, emailRedirectTo: window.location.origin },
    })
    setBusy(false)
    setMsg(error ? { kind: 'error', text: 'Nu am putut trimite linkul. Contul există?' } : { kind: 'ok', text: 'Ți-am trimis un link pe email.' })
  }

  return (
    <div className="login fade-in">
      <div className="login-box">
        <div className="login-head">
          <Logo size={56} label="Content Farm" />
          <div style={{ fontSize: 17, fontWeight: 600 }}>Content Farm</div>
          <h1 style={{ fontSize: 34, margin: '8px 0 0' }}>Intră în cont</h1>
          <p className="muted" style={{ fontSize: 16 }}>Doar pentru echipă. Conturile le face administratorul.</p>
        </div>

        {!supabase ? (
          <div className="card alert alert-error" style={{ width: '100%' }}>
            Supabase nu e configurat: lipsesc VITE_SUPABASE_URL și VITE_SUPABASE_ANON_KEY în web/.env.local.
          </div>
        ) : (
          <form className="card login-form" onSubmit={withPassword}>
            <div>
              <label className="label" htmlFor="email" style={{ fontSize: 14 }}>Email</label>
              <input id="email" className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nume@echipa.test" />
            </div>
            <div>
              <label className="label" htmlFor="pass" style={{ fontSize: 14 }}>Parola</label>
              <input id="pass" className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Parola" />
            </div>
            {msg && <div className={`alert ${msg.kind === 'error' ? 'alert-error' : 'alert-ok'}`}>{msg.text}</div>}
            <button type="submit" className="btn btn-primary" disabled={busy || !email || !password}>Intră</button>
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={withLink} style={{ fontSize: 15 }}>Trimite-mi un link pe email</button>
          </form>
        )}
        <p className="muted small" style={{ textAlign: 'center', fontSize: 12 }}>Înscrierile publice sunt oprite. Datele din aplicație sunt fictive.</p>
      </div>
    </div>
  )
}
