// Ghidul de creare a unui avatar (/avatare/nou), pasul 1 (docs/design/ecrane/Avatar-start.dc.html): numele, pentru cine e,
// cum arată și personalitatea, iar la oameni reali acordul (regula 9.2). Formularul în coloana principală, pașii ghidului în cea laterală.
// Scrie un rând nou în tabela avatars, apoi duce la fișa lui. Un avatar `artist` fără `consent` e refuzat de bază (constrângerea artist_needs_consent).
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import Icon from '../components/Icon'
import PageHeader from '../components/PageHeader'
import '../styles/avatare.css'

// Ce poate permite acordul: cheia se scrie în consent.ce_e_permis, eticheta apare pe buton.
const PERMS: [string, string][] = [['chip', 'Chipul'], ['voce', 'Vocea'], ['publicare', 'Publicarea']]
// Pașii ghidului, afișați în coloana laterală; pagina asta e primul.
const STEPS = ['Început și acord', 'Poze, cu verificare', 'Planșe, una câte una', 'Vocea', 'Gata de folosit']

// Formularul primului pas; „Continuă” salvează avatarul și deschide fișa, unde urmează pozele.
export default function AvatarNou() {
  const nav = useNavigate()
  const [name, setName] = useState('')
  const [kind, setKind] = useState<'fictional' | 'artist'>('fictional')
  const [description, setDescription] = useState('')
  const [personality, setPersonality] = useState('')
  const [cine, setCine] = useState('')
  const [pana, setPana] = useState('')
  const [perms, setPerms] = useState<Record<string, boolean>>({ chip: true })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  // Acordul e complet când are cine, până când și măcar chipul permis; la personaje inventate nu e nevoie de el.
  const consentOk = kind === 'fictional' || (cine.trim().length > 2 && pana && perms.chip)
  const ready = name.trim().length > 1 && consentOk && !busy

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!supabase || !ready) return
    setBusy(true)
    setErr(null)
    // Singura scriere a paginii: rândul nou din avatars (neschimbată față de versiunea anterioară).
    const { data, error } = await supabase.from('avatars').insert({
      name: name.trim(),
      kind,
      description: description.trim() || null,
      personality: personality.trim() || null,
      // Aceleași câmpuri ca acordurile puse de Dennis: cine, cum, data, ce_e_permis, pana_cand, regula.
      consent: kind === 'artist' ? {
        cine: cine.trim(), cum: 'acord scris, înregistrat în aplicație', data: new Date().toISOString().slice(0, 10),
        ce_e_permis: Object.keys(perms).filter((k) => perms[k]), pana_cand: pana,
        regula: 'Art. 9.2 HackStage: doar artiști Global Records, cu materialele organizatorilor',
      } : null,
    }).select('id').single()
    setBusy(false)
    if (error) setErr('Nu s-a salvat: ' + error.message)
    else nav(`/avatare/${(data as { id: string }).id}`)
  }

  // Antetul stă în <form>, ca „Continuă” din antet să trimită formularul.
  return (
    <form onSubmit={submit}>
      <PageHeader
        title="Avatar nou"
        subtitle="Pasul 1 din 5: numele, pentru cine e și, la oameni reali, acordul."
        meta={<span className="show-mobile">Pasul 1 din 5</span>}
        actions={<button type="submit" className="btn btn-primary" disabled={!ready}><Icon name="arrow" size={16} />{busy ? 'Se salvează…' : consentOk ? 'Continuă' : 'Completează acordul'}</button>}
      />
      {err && <div className="alert alert-error av-alert" role="alert">{err}</div>}

      <div className="av-form">
        <section className="card av-fields" aria-label="Datele avatarului">
          <div>
            <label className="label" htmlFor="nm">Numele avatarului</label>
            <input id="nm" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Deținutul 2" autoComplete="off" />
          </div>
          <div>
            <div className="label" id="kind-label">Pentru cine e</div>
            <div className="seg on-white av-seg-full" role="radiogroup" aria-labelledby="kind-label">
              <button type="button" role="radio" aria-checked={kind === 'fictional'} className={kind === 'fictional' ? 'on' : ''} onClick={() => setKind('fictional')}><Icon name="sparkle" size={16} />Personaj inventat</button>
              <button type="button" role="radio" aria-checked={kind === 'artist'} className={kind === 'artist' ? 'on' : ''} onClick={() => setKind('artist')}><Icon name="user" size={16} />Persoană reală</button>
            </div>
          </div>

          {kind === 'fictional' ? (
            // Personaj inventat: descrierea și personalitatea ajută scenariul și planșele.
            <div className="fade-in av-fields">
              <div>
                <label className="label" htmlFor="ds">Cum arată</label>
                <textarea id="ds" className="input" rows={3} value={description} onChange={(e) => setDescription(e.target.value)}
                  placeholder="Bărbat de 30 de ani, ras în cap, tatuaj cu planuri pe piept, cămașă chambray de deținut." />
              </div>
              <div>
                <label className="label" htmlFor="pr">Personalitatea</label>
                <input id="pr" className="input" value={personality} onChange={(e) => setPersonality(e.target.value)} placeholder="calm, genial, vorbește puțin" />
              </div>
            </div>
          ) : (
            // Persoană reală: acordul scris e obligatoriu (cine, până când, ce e permis).
            <div className="fade-in av-fields">
              <div className="alert av-warn">Doar artiști Global Records, cu materialele organizatorilor. Fără acord scris, avatarul nu intră în producție.</div>
              <div>
                <label className="label" htmlFor="cine">Cine își dă acordul</label>
                <input id="cine" className="input" value={cine} onChange={(e) => setCine(e.target.value)} placeholder="Numele artistului și al reprezentantului" />
              </div>
              <div>
                <label className="label" htmlFor="pana">Până când</label>
                <input id="pana" className="input" type="date" value={pana} onChange={(e) => setPana(e.target.value)} />
              </div>
              <div>
                <div className="label" id="perms-label">Ce e permis</div>
                <div className="av-perms" role="group" aria-labelledby="perms-label">
                  {PERMS.map(([k, l]) => (
                    <button key={k} type="button" aria-pressed={!!perms[k]} className={`btn btn-sm ${perms[k] ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setPerms({ ...perms, [k]: !perms[k] })}>{l}</button>
                  ))}
                </div>
              </div>
              <div>
                <label className="label" htmlFor="desc2">Cum arată <span className="av-optional">(opțional)</span></label>
                <input id="desc2" className="input" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Ajută scenariul; pozele rămân sursa principală." />
              </div>
            </div>
          )}
        </section>

        {/* Coloana laterală: pașii ghidului; pe telefon vine sub formular. */}
        <aside className="card tight" aria-labelledby="steps-title">
          <h2 id="steps-title">Pașii ghidului</h2>
          <ol className="av-steps">
            {STEPS.map((s, i) => (
              <li key={s} className={i === 0 ? 'on' : ''} aria-current={i === 0 ? 'step' : undefined}>
                <span className="av-step-num">{i + 1}</span>{s}
              </li>
            ))}
          </ol>
        </aside>
      </div>
    </form>
  )
}
