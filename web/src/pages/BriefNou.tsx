// Pagina /briefuri/nou: formularul „Clip dintr-o idee”, deschis din „+ Creează” sau din paginile care trimit o idee precompletată (state.idea).
// Citește avatars (și, prin EditStylePicker, edit_patterns / edit_profiles); scrie un rând nou în briefs, cu stilurile de editare
// bifate (edit_styles) și materialele de referință (refs, urcate de RefUploader în media). Exportă și NextSteps, coloana laterală folosită și de Scurtmetraj.
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import VerifiedBadge from '../components/VerifiedBadge'
import AvatarFace from '../components/AvatarFace'
import { GOALS, LANGUAGES, isVerified, type Avatar, type BriefRef, type CastItem, type Goal, type Presence } from '../lib/data'
import EditStylePicker from '../components/EditStylePicker'
import RefUploader from '../components/RefUploader'
import PropPicker from '../components/PropPicker'
import Flag from '../components/Flag'
import PageHeader from '../components/PageHeader'
import '../styles/briefuri.css'
import Icon, { type IconName } from '../components/Icon'

// Iconița fiecărui scop, lângă eticheta lui din GOALS
const GOAL_ICON: Record<Goal, IconName> = { song: 'music', tickets: 'ticket', other: 'edit' }

const PRESENCE: [Presence, string][] = [['all', 'În toate cadrele'], ['occasional', 'Ocazional'], ['once', 'O dată']]
// Pașii din coloana laterală, în ordinea în care se întâmplă după „Pornește”.
const STEPS = ['Regizorul interpretează brief-ul (JSON)', 'Brief-ul creativ, de aprobat', 'Storyboard-ul, aprobat pe cadre', 'Cadrele-cheie și video cu voce', 'Montajul și variantele, în Clipuri']

// Brief nou: ideea scrisă liber, scopul (cu „Altul” scris de om), limba (cu steag), distribuția; coloana principală + pașii în coloana laterală (docs/17-interfata.md).
// Scrie un rând în `briefs` cu status 'new'; pipeline-ul lui Dennis îl ia de acolo, iar trigger-ul t_brief_direct pune
// jobul brief.direct: regizorul (Claude) scrie JSON-ul de regie, legat apoi din pagina de detalii.
export default function BriefNou() {
  const nav = useNavigate()
  const loc = useLocation()
  const [idea, setIdea] = useState(() => (loc.state as { idea?: string } | null)?.idea ?? '')
  const [goal, setGoal] = useState<Goal>('song')
  const [ticketUrl, setTicketUrl] = useState('')
  const [goalNote, setGoalNote] = useState('')                      // scopul scris de om la „Altul”
  const [language, setLanguage] = useState('ro')
  const [cast, setCast] = useState<CastItem[]>([])
  const [styles, setStyles] = useState<string[]>([])               // stilurile de editare bifate
  const [refs, setRefs] = useState<BriefRef[]>([])                 // materialele de referință urcate
  const [props, setProps] = useState<string[]>([])                 // recuzita aleasă (id-uri din props)
  const [avatars, setAvatars] = useState<Avatar[]>([])
  const [picker, setPicker] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    supabase?.from('avatars').select('id, name, kind, consent, sheet_url').order('created_at').then(({ data }) => setAvatars((data as Avatar[]) ?? []))
  }, [])

  const byId = new Map(avatars.map((a) => [a.id, a]))
  const free = avatars.filter((a) => !cast.some((c) => c.avatar_id === a.id))
  const update = (i: number, patch: Partial<CastItem>) => setCast(cast.map((c, j) => (j === i ? { ...c, ...patch } : c)))

  const ticketOk = goal !== 'tickets' || /^https?:\/\/\S+$/.test(ticketUrl.trim())
  const noteOk = goal !== 'other' || goalNote.trim().length >= 3
  const canSubmit = idea.trim().length >= 10 && ticketOk && noteOk && !busy

  async function submit(e?: FormEvent) {
    e?.preventDefault()
    if (!supabase || !canSubmit) return
    setBusy(true)
    setError(null)
    const { error } = await supabase.from('briefs').insert({
      subject: idea.trim(),
      goal,
      ticket_url: goal === 'tickets' ? ticketUrl.trim() : null,
      goal_note: goal === 'other' ? goalNote.trim() : null,
      language,
      cast: cast.map((c) => ({ ...c, role: c.role.trim(), role_reference: c.role_reference.trim() })),
      edit_styles: styles,
      props: props.length ? props : null,
      refs: refs.map((r) => ({ ...r, note: r.note.trim() })),
    })
    setBusy(false)
    if (error) setError('Nu s-a salvat: ' + error.message)
    else nav('/briefuri', { state: { created: true } })
  }

  const startBtn = (cls = '') => (
    <button type="submit" className={`btn btn-primary ${cls}`} disabled={!canSubmit}><Icon name="play" size={16} />{busy ? 'Se trimite…' : 'Pornește'}</button>
  )

  return (
    // Tot ecranul e formularul, ca „Pornește” din antet să trimită același formular ca butonul de la final.
    <form onSubmit={submit}>
      <PageHeader title="Brief nou" subtitle="Scrie ideea cum îți vine; sistemul o transformă într-un brief creativ complet, iar tu doar îl aprobi."
        actions={startBtn('bf-head-submit')} />
      {error && <div className="alert alert-error bf-alert">{error}</div>}

      <div className="bf-layout">
        <div className="bf-main">
          {/* Ideea, scrisă liber */}
          <section className="card">
            <label className="label" htmlFor="idea">Ideea</label>
            <textarea id="idea" className="input" rows={5} value={idea} onChange={(e) => setIdea(e.target.value)}
              placeholder="Un clip în care Deținutul 1 evadează din celulă cu planul tatuat pe corp și ajunge la Beach, Please!" />
            <p className="bf-help">Fără prompturi. Dacă lipsește ceva esențial, sistemul te întreabă.</p>
          </section>

          {/* Scopul și limba, pe un rând (pe telefon una sub alta); dedesubt, câmpul cerut de scop: linkul de bilet sau scopul scris */}
          <section className="card bf-fields">
            <div className="bf-row bf-row-goal">
              <div>
                <div className="label" id="goal-l">Scopul</div>
                <div className="seg on-white fill" role="group" aria-labelledby="goal-l">
                  {GOALS.map(([g, l]) => (
                    <button key={g} type="button" aria-pressed={goal === g} className={goal === g ? 'on' : ''} onClick={() => setGoal(g)}><Icon name={GOAL_ICON[g]} size={16} />{l}</button>
                  ))}
                </div>
              </div>
              <div>
                <div className="label" id="lang-l">Limba</div>
                <div className="seg on-white fill" role="group" aria-labelledby="lang-l">
                  {LANGUAGES.map(([c, l]) => (
                    <button key={c} type="button" aria-pressed={language === c} className={`bf-lang${language === c ? ' on' : ''}`} onClick={() => setLanguage(c)}><Flag code={c} />{l}</button>
                  ))}
                </div>
              </div>
            </div>
            {goal === 'tickets' && (
              <div className="fade-in">
                <label className="label" htmlFor="ticket">Linkul de bilet</label>
                <input id="ticket" className="input" type="url" value={ticketUrl} onChange={(e) => setTicketUrl(e.target.value)} placeholder="https://bilete.exemplu.ro/beach-please" />
              </div>
            )}
            {goal === 'other' && (
              <div className="fade-in">
                <label className="label" htmlFor="goal-note">Care e scopul?</label>
                <input id="goal-note" className="input" value={goalNote} onChange={(e) => setGoalNote(e.target.value)} maxLength={200}
                  placeholder="Creștem urmăritorii contului înainte de turneu" />
              </div>
            )}
          </section>

          {/* Distribuția: avatarele alese, cu rol, referință internă și cât apar */}
          <section className="card">
            <div className="bf-sec-head">
              <div>
                <h2>Distribuția</h2>
                <p>Cine apare, ce rol are și cât apare.</p>
              </div>
              <button type="button" className="btn btn-tint btn-sm" aria-expanded={picker} onClick={() => setPicker(!picker)}><Icon name="user-plus" size={16} />Adaugă avatar</button>
            </div>

            {picker && (
              <div className="soft fade-in bf-picker">
                {free.map((a) => (
                  <button key={a.id} type="button" className="user-pill"
                    onClick={() => { setCast([...cast, { avatar_id: a.id, role: '', role_reference: '', presence: cast.length ? 'occasional' : 'all' }]); setPicker(false) }}>
                    <AvatarFace name={a.name} sheetUrl={a.sheet_url} className="bf-init-sm" />{a.name}{isVerified(a) && <VerifiedBadge size={16} />}
                  </button>
                ))}
                {free.length === 0 && <span className="muted">{avatars.length ? 'Toate avatarele sunt deja în distribuție.' : 'Nu există avatare încă.'}</span>}
                <Link to="/avatare" className="btn btn-secondary btn-sm"><Icon name="plus" size={16} />Avatar nou</Link>
              </div>
            )}

            <div className="bf-cast">
              {cast.map((c, i) => {
                const a = byId.get(c.avatar_id)
                return (
                  <div key={c.avatar_id} className="soft on-soft bf-cast-item">
                    <AvatarFace name={a?.name ?? '?'} sheetUrl={a?.sheet_url} className="bf-init" />
                    <div className="bf-cast-body">
                      <div className="bf-cast-top">
                        <span className="bf-name-row"><span className="bf-cast-name one-line">{a?.name}</span>{isVerified(a) && <VerifiedBadge size={18} />}</span>
                        <div className="seg small" role="group" aria-label="Cât apare">
                          {PRESENCE.map(([p, l]) => (
                            <button key={p} type="button" aria-pressed={c.presence === p} className={c.presence === p ? 'on' : ''} onClick={() => update(i, { presence: p })}>{l}</button>
                          ))}
                        </div>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setCast(cast.filter((_, j) => j !== i))}><Icon name="close" size={16} />Scoate</button>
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
            <p className="bf-help">Referința de rol nu apare niciodată în clip, în subtitrări sau în descrierea postării.</p>
          </section>

          {/* Recuzita: obiectele din bibliotecă care apar în clip, cu poza lor ca referință exactă */}
          <section className="card">
            <div className="bf-sec-head"><div><h2>Recuzita</h2><p>Obiectele care apar în clip. Fără niciuna aleasă, regizorul vede toată biblioteca.</p></div></div>
            <PropPicker value={props} onChange={setProps} />
          </section>

          {/* Materialele de referință: imagini și PDF-uri de folosit în clip, fiecare cu nota lui */}
          <section className="card">
            <div className="bf-sec-head"><div><h2>Materiale de referință</h2><p>Ce trebuie să apară sau să inspire clipul: biletul, afișul, logo-ul, locul.</p></div></div>
            <RefUploader value={refs} onChange={setRefs} />
          </section>

          {/* Stilul de editare: patternurile măsurate în reel-urile reale, bifate de om; regizorul le dozează după poveste */}
          <section className="card">
            <div className="bf-sec-head"><div><h2>Stilul de editare</h2><p>Învățat din reel-urile Selly, Nibiru și Beach, Please!. Regizorul îl dozează: tot la hype, doar subtitrări, culoare și final la povești.</p></div></div>
            <EditStylePicker value={styles} onChange={setStyles} />
          </section>

          {/* Finalul formularului: butonul principal */}
          <div className="bf-submit">
            <p>{idea.trim().length < 10 ? 'Scrie ideea în cel puțin o propoziție ca să poți porni.' : !ticketOk ? 'Adaugă un link de bilet valid.' : !noteOk ? 'Scrie pe scurt care e scopul.' : 'Gata de pornit.'}</p>
            {startBtn()}
          </div>
        </div>

        <aside className="bf-side">
          <NextSteps steps={STEPS} />
        </aside>
      </div>
    </form>
  )
}

// Coloana laterală a formularelor de creare (BriefNou, Scurtmetraj): ce urmează după ce pornești, numerotat, plus nota de etichetare AI.
export function NextSteps({ steps }: { steps: string[] }) {
  return (
    <>
      <section className="card tight">
        <div className="bf-sec-head"><div><h2>Ce urmează după ce pornești</h2></div></div>
        <ol className="bf-steps">
          {steps.map((s, i) => <li key={s}><span>{i + 1}</span><span>{s}</span></li>)}
        </ol>
      </section>
      <p className="bf-note">Tot conținutul generat cu AI se etichetează la publicare. Doar date fictive.</p>
    </>
  )
}
