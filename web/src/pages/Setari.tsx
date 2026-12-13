import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { TOASTS } from '../lib/notify'
import { money, platformLabel, when } from '../lib/data'
import PageHeader from '../components/PageHeader'
import '../styles/sistem.css'
import Icon from '../components/Icon'

// Pagina Setări (ruta /setari, grupul „Sistem”): Contul, Costuri, Echipa, Modele, Publicare, Notificări și Regulile conținutului,
// fiecare într-un card cu titlu, pe o grilă de două coloane (una pe telefon). Citește costul de azi din `jobs`, plafonul din `settings`
// și ultimele postări din `posts`; comutatorul de notificări scrie doar în localStorage. Cheile de acces nu apar și nu se cer aici.

// Modelele folosite: [ce, cum, pastila].
const MODELS: [string, string, string][] = [
  ['Calitatea', 'Ciornă: Veo 3.1 Fast · Final: Seedance 2.5 sau Veo 3.1', 'Pe cadru'],
  ['Imaginile', 'Motorul nostru (Z-Image); oamenii pe Nano Banana Pro', 'Automat'],
  ['Avatarul', 'Pachetul de 4 planșe la calitate maximă', '~1,1 $'],
]
// Echipa: [rolul, ce face], în cuvinte simple, fără nume de foldere.
const TEAM: [string, string][] = [
  ['Creierul și producția', 'Documentare, scenariu, imagini, video și voce'],
  ['Montaj și publicare', 'Montajul, variantele, publicarea și cifrele'],
  ['Interfața', 'Aplicația pe care o folosește echipa'],
  ['Organizare și juriu', 'Organizatori, materiale, prezentare'],
]
// Conturile de publicare: [platforma, nota].
const ACCOUNTS: [string, string][] = [
  ['instagram', 'neurotech.group, prin Blotato; postarea e publică'],
  ['tiktok', 'Prin Blotato; privat cât durează probele'],
]
// Regulile conținutului, aplicate mereu.
const RULES: string[] = [
  'Eticheta AI pe tot ce generăm',
  'Chip și voce reale doar cu acord',
  'Muzica doar din materialele organizatorilor',
  'Fără date personale reale în unelte AI',
]

type LastPost = { platform: string; status: string; posted_at: string | null; created_at: string }

// Cardul unei secțiuni: titlul (h2), o propoziție opțională, rândurile și nota de jos.
function Section({ title, desc, note, wide, children }: { title: string; desc?: string; note?: ReactNode; wide?: boolean; children: ReactNode }) {
  return (
    <section className={`card sys-section${wide ? ' sys-wide' : ''}`} aria-label={title}>
      <header className="sys-section-head"><h2>{title}</h2>{desc && <p>{desc}</p>}</header>
      {children}
      {note && <p className="sys-note">{note}</p>}
    </section>
  )
}

// Un rând de setare: eticheta (și descrierea) în stânga, valoarea sau controlul aliniat la dreapta.
function Row({ label, hint, children }: { label: string; hint?: string; children?: ReactNode }) {
  return (
    <div className="sys-row">
      <div className="sys-row-label"><b>{label}</b>{hint && <span>{hint}</span>}</div>
      {children}
    </div>
  )
}

export default function Setari() {
  const { session } = useAuth()
  const [today, setToday] = useState<number | null>(null)
  const [budget, setBudget] = useState<number | null>(null)
  const [last, setLast] = useState<LastPost[]>([])
  const [toasts, setToasts] = useState(localStorage.getItem(TOASTS) !== 'off')

  // Citirile (neschimbate): costul de azi, plafonul zilnic, ultimele 20 de postări.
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
  // Comutatorul de mesaje scurte: doar pe acest dispozitiv.
  const toggleToasts = () => { const on = !toasts; localStorage.setItem(TOASTS, on ? 'on' : 'off'); setToasts(on) }
  const pct = budget && today != null ? Math.min(100, Math.round((today / budget) * 100)) : null

  return (
    <>
      <PageHeader title="Setări" subtitle="Contul, costurile, echipa, modelele, publicarea și notificările, pe o singură pagină." />

      <div className="sys-settings">
        <Section title="Contul" desc="Cu ce cont ești în aplicație.">
          <Row label="Email"><span className="sys-row-value">{session?.user.email ?? '–'}</span></Row>
          <Row label="Ultima intrare"><span className="sys-row-value">{session?.user.last_sign_in_at ? when(session.user.last_sign_in_at) : '–'}</span></Row>
          <Row label="Ieșirea" hint="Închide sesiunea pe acest dispozitiv.">
            <span className="sys-row-end"><button type="button" className="btn btn-secondary btn-sm sys-signout" onClick={() => supabase?.auth.signOut()}><Icon name="logout" size={16} />Ieși din cont</button></span>
          </Row>
        </Section>

        <Section title="Costuri" desc="Costul măsurat al pașilor rulați azi.">
          <div className="sys-cost">
            <span className="sys-cost-value">{money(today)}</span>
            <Link to="/joburi" className="btn btn-secondary btn-sm"><Icon name="list" size={16} />Vezi joburile</Link>
          </div>
          {pct != null ? (
            <>
              <div className="sys-meter" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Din plafonul zilnic"><span className={pct >= 90 ? 'hot' : undefined} style={{ width: `${pct}%` }} /></div>
              <p className="sys-note">{pct}% din plafonul de {money(budget)} pe zi.</p>
            </>
          ) : <p className="sys-note">Plafonul pe zi nu e setat încă.</p>}
        </Section>

        <Section title="Echipa" desc="Cine răspunde de fiecare parte." note="Conturile noi le face administratorul; înscrierile publice sunt oprite.">
          {TEAM.map(([a, b]) => <Row key={a} label={a} hint={b} />)}
        </Section>

        <Section title="Modele" desc="Ce modele rulează în producție." note="Modelul pe fiecare cadru îl alege sistemul; costul real apare în Joburi.">
          {MODELS.map(([a, b, c]) => <Row key={a} label={a} hint={b}><span className="sys-row-end"><span className="pill pill-gray">{c}</span></span></Row>)}
        </Section>

        <Section title="Publicare" desc="Conturile pe care pleacă clipurile." note="Cheile de acces stau doar pe server; aplicația nu le arată și nu le cere.">
          {ACCOUNTS.map(([pl, note]) => {
            const p = lastOn(pl)
            return <Row key={pl} label={platformLabel(pl)} hint={note}><span className="sys-row-value muted">{p ? `Ultima: ${when(p.posted_at ?? p.created_at)}` : 'Nicio postare'}</span></Row>
          })}
        </Section>

        <Section title="Notificări" desc="Ce vezi în aplicație când se termină ceva." note="Setarea rămâne doar pe acest dispozitiv.">
          <Row label="Mesaje scurte în colț" hint="Clip montat, storyboard gata, pas eșuat">
            <span className="sys-row-end"><button type="button" role="switch" aria-checked={toasts} aria-label="Mesaje scurte" onClick={toggleToasts} className="switch" data-on={toasts}><span /></button></span>
          </Row>
        </Section>

        <Section title="Regulile conținutului" desc="Se aplică mereu, la fiecare clip." wide>
          <div className="sys-rules">
            {RULES.map((a) => <Row key={a} label={a}><span className="sys-row-end"><span className="pill pill-green">Mereu</span></span></Row>)}
          </div>
        </Section>
      </div>
    </>
  )
}
