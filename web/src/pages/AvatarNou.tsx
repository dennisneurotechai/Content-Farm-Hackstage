import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'

const PERMS: [string, string][] = [['chip', 'Chipul'], ['voce', 'Vocea'], ['publicare', 'Publicarea']]

// Avatar nou, pasul 1 (docs/design/ecrane/Avatar-start.dc.html): numele, inventat sau real, acordul (regula 9.2).
// Un avatar `artist` fără `consent` e refuzat de bază (constrângerea artist_needs_consent).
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

  const consentOk = kind === 'fictional' || (cine.trim().length > 2 && pana && perms.chip)
  const ready = name.trim().length > 1 && consentOk && !busy

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!supabase || !ready) return
    setBusy(true)
    setErr(null)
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

  return (
    <form onSubmit={submit}>
      <Link to="/avatare" className="crumb">Avatare</Link>
      <div className="title-row" style={{ marginTop: 8 }}>
        <div>
          <h1>Avatar nou</h1>
          <p>Pasul 1 din 5. Numele, pentru cine e și, la oameni reali, acordul.</p>
        </div>
        <div className="title-actions"><button type="submit" className="btn btn-primary" disabled={!ready}>{consentOk ? 'Continuă' : 'Acordul'}</button></div>
      </div>
      {err && <div className="alert alert-error" style={{ marginBottom: 16 }}>{err}</div>}

      <div className="cols">
        <section className="card col-main" style={{ gap: 20 }}>
          <div>
            <label className="label" htmlFor="nm">Numele avatarului</label>
            <input id="nm" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Deținutul 2" />
          </div>
          <div>
            <div className="label">Pentru cine e</div>
            <div className="seg on-white" style={{ display: 'flex' }}>
              <button type="button" style={{ flex: 1 }} className={kind === 'fictional' ? 'on' : ''} onClick={() => setKind('fictional')}>Personaj inventat</button>
              <button type="button" style={{ flex: 1 }} className={kind === 'artist' ? 'on' : ''} onClick={() => setKind('artist')}>Persoană reală</button>
            </div>
          </div>

          {kind === 'fictional' ? (
            <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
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
            <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <div className="alert" style={{ background: 'rgba(196,120,0,0.1)', color: '#8a5300' }}>Doar artiști Global Records, cu materialele organizatorilor. Fără acord scris, avatarul nu intră în producție.</div>
              <div>
                <label className="label" htmlFor="cine">Cine își dă acordul</label>
                <input id="cine" className="input" value={cine} onChange={(e) => setCine(e.target.value)} placeholder="Numele artistului și al reprezentantului" />
              </div>
              <div>
                <label className="label" htmlFor="pana">Până când</label>
                <input id="pana" className="input" type="date" value={pana} onChange={(e) => setPana(e.target.value)} />
              </div>
              <div>
                <div className="label">Ce e permis</div>
                <div style={{ display: 'flex', gap: 8 }}>
                  {PERMS.map(([k, l]) => (
                    <button key={k} type="button" className={`btn btn-sm ${perms[k] ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setPerms({ ...perms, [k]: !perms[k] })}>{l}</button>
                  ))}
                </div>
              </div>
              <div>
                <label className="label" htmlFor="desc2">Cum arată <span className="muted" style={{ fontWeight: 400 }}>(opțional)</span></label>
                <input id="desc2" className="input" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Ajută scenariul; pozele rămân sursa principală." />
              </div>
            </div>
          )}
        </section>

        <aside className="card tight col-side">
          <h2 style={{ marginBottom: 6 }}>Pașii ghidului</h2>
          {['Început și acord', 'Poze, cu verificare', 'Planșe, una câte una', 'Vocea', 'Gata de folosit'].map((s, i) => (
            <div key={s} style={{ display: 'flex', gap: 12, alignItems: 'center', fontSize: 15 }}>
              <span className={`pill ${i === 0 ? 'pill-blue' : 'pill-gray'}`} style={{ width: 26, height: 26, padding: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>{i + 1}</span>{s}
            </div>
          ))}
        </aside>
      </div>
    </form>
  )
}
