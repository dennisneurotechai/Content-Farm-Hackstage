import { useState, type FormEvent } from 'react'
import Logo from '../components/Logo'
import { supabase } from '../lib/supabase'
import '../styles/sistem.css'
import Icon from '../components/Icon'
import { JURY, loginEmail } from '../lib/login'

// Ecranul de intrare (ruta /login, grupul „Sistem”): un card centrat cu logoul, titlul, Email + Parola și mesajul de eroare.
// Intrarea e cu parolă (signInWithPassword) sau cu link pe email (signInWithOtp, fără conturi noi). Înscrierile publice sunt oprite.
// Se poate intra și cu un nume de utilizator (lib/login.ts); sub formular stă contul juriului, cu buton de completare.
// Etichetele „Email”, „Parola” și butonul „Intră” le folosesc testele automate (worker/tmp/shot.mjs): nu se redenumesc.

type Msg = { kind: 'error' | 'ok'; text: string } | null

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<Msg>(null)

  // Intrarea cu parolă (neschimbată); mesajul de eroare fără detalii tehnice.
  async function withPassword(e: FormEvent) {
    e.preventDefault()
    if (!supabase) return
    setBusy(true)
    setMsg(null)
    const { error } = await supabase.auth.signInWithPassword({ email: loginEmail(email), password })
    setBusy(false)
    if (error) setMsg({ kind: 'error', text: /invalid/i.test(error.message) ? 'Emailul sau parola nu se potrivesc.' : 'Nu am putut intra. Încearcă din nou.' })
  }

  // Linkul pe email (neschimbat): doar pentru conturi existente.
  async function withLink() {
    if (!supabase) return
    if (!email.trim()) {
      setMsg({ kind: 'error', text: 'Scrie întâi emailul.' })
      return
    }
    setBusy(true)
    setMsg(null)
    const { error } = await supabase.auth.signInWithOtp({
      email: loginEmail(email),
      options: { shouldCreateUser: false, emailRedirectTo: window.location.origin },
    })
    setBusy(false)
    setMsg(error ? { kind: 'error', text: 'Nu am putut trimite linkul. Contul există?' } : { kind: 'ok', text: 'Ți-am trimis un link pe email.' })
  }

  return (
    <main className="sys-login fade-in">
      <div className="sys-login-box">
        <section className="card sys-login-card" aria-labelledby="login-title">
          <header className="sys-login-head">
            <Logo size={56} label="Content Farm" />
            <h1 id="login-title">Intră în Content Farm</h1>
            <p>Pentru echipă și pentru juriul HackStage.</p>
          </header>

          {!supabase ? (
            /* Lipsește configurarea locală: mesajul e pentru cine pornește aplicația. */
            <div className="alert alert-error sys-config" role="alert">
              Aplicația nu e legată de baza de date. Lipsesc <code>VITE_SUPABASE_URL</code> și <code>VITE_SUPABASE_ANON_KEY</code> în <code>web/.env.local</code>.
            </div>
          ) : (
            <form className="sys-login-form" onSubmit={withPassword}>
              <div className="sys-field">
                <label className="label" htmlFor="email">Email sau utilizator</label>
                <input id="email" className="input" type="text" inputMode="email" autoCapitalize="none" autoCorrect="off" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nume@echipa.test" />
              </div>
              <div className="sys-field">
                <label className="label" htmlFor="pass">Parola</label>
                <input id="pass" className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Parola" />
              </div>
              {/* Mesajul: anunțat de cititoarele de ecran (role=alert la eroare, status la succes). */}
              {msg && <div className={`alert ${msg.kind === 'error' ? 'alert-error' : 'alert-ok'}`} role={msg.kind === 'error' ? 'alert' : 'status'}>{msg.text}</div>}
              <div className="sys-login-actions">
                <button type="submit" className="btn btn-primary" disabled={busy || !email || !password}><Icon name="login" size={16} />Intră</button>
                <button type="button" className="btn btn-secondary" disabled={busy} onClick={withLink}><Icon name="mail" size={16} />Trimite-mi un link pe email</button>
              </div>
            </form>
          )}
          {/* Contul juriului: datele la vedere și un buton care le pune în formular */}
          {supabase && (
            <aside className="sys-jury" aria-label="Contul pentru juriu">
              <div className="sys-jury-head"><span className="sys-jury-ico"><Icon name="user" size={18} /></span><b>Ești din juriul HackStage?</b></div>
              <dl className="sys-jury-rows">
                <div><dt>Utilizator</dt><dd><code>{JURY.user}</code></dd></div>
                <div><dt>Parola</dt><dd><code>{JURY.password}</code></dd></div>
              </dl>
              <button type="button" className="btn btn-secondary" onClick={() => { setEmail(JURY.user); setPassword(JURY.password); setMsg(null) }}><Icon name="check" size={16} />Completează datele</button>
            </aside>
          )}
        </section>
        <p className="sys-login-foot">Înscrierile publice sunt oprite. Datele din aplicație sunt fictive.</p>
      </div>
    </main>
  )
}
