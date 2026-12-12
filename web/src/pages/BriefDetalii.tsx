import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import VerifiedBadge from '../components/VerifiedBadge'
import AvatarFace from '../components/AvatarFace'
import { isVerified, when, type Avatar, type Brief, type ScriptFull } from '../lib/data'
import PageHeader from '../components/PageHeader'
import '../styles/briefuri.css'

// Pagina /briefuri/:id/detalii, deschisă din pagina brief-ului: ideea întreagă, brief-ul creativ scris de Claude, textul postării
// ca listă etichetă–valoare, distribuția în coloana laterală (docs/17-interfata.md). Doar citește briefs, scripts, avatars.
export default function BriefDetalii() {
  const { id } = useParams()
  const [brief, setBrief] = useState<Brief | null>(null)
  const [script, setScript] = useState<ScriptFull | null>(null)
  const [names, setNames] = useState<Record<string, string>>({})
  const [verified, setVerified] = useState<Set<string>>(new Set())   // avatarele cu bifă (isVerified)
  const [faces, setFaces] = useState<Record<string, string | null>>({})   // portretul fiecărui avatar (sheet_url)

  useEffect(() => {
    if (!supabase || !id) return
    const sb = supabase
    Promise.all([
      sb.from('briefs').select('*').eq('id', id).maybeSingle(),
      sb.from('scripts').select('id, brief_id, status, storyboard, created_at, updated_at').eq('brief_id', id).order('created_at', { ascending: false }).limit(1),
    ]).then(async ([b, s]) => {
      const br = b.data as Brief | null
      setBrief(br)
      setScript(((s.data as ScriptFull[]) ?? [])[0] ?? null)
      const ids = (br?.cast ?? []).map((c) => c.avatar_id)
      if (ids.length) {
        const { data } = await sb.from('avatars').select('id, name, kind, consent, sheet_url').in('id', ids)
        const list = (data as Avatar[]) ?? []
        setNames(Object.fromEntries(list.map((a) => [a.id, a.name])))
        setVerified(new Set(list.filter(isVerified).map((a) => a.id)))
        setFaces(Object.fromEntries(list.map((a) => [a.id, a.sheet_url ?? null])))
      }
    })
  }, [id])

  const sb = script?.storyboard
  const rows: [string, string | null | undefined][] = brief ? [
    ['Ideea', brief.subject],
    ['Scopul', brief.goal === 'tickets' ? 'Vânzare de bilete' : 'Lansare de piesă'],
    ['Tema', brief.theme],
    ['Linkul de bilet', brief.ticket_url],
    ['Limba', brief.language === 'en' ? 'Engleză' : 'Română'],
    ['Cârligul, primele 2 s', sb?.hook],
    ['Limbajul vizual', sb?.visual_language ? [sb.visual_language.palette, sb.visual_language.light, sb.visual_language.film, sb.visual_language.lenses].filter(Boolean).join(' · ') : null],
    ['Muzica', sb?.music?.asset ? `${sb.music.asset.split('/').pop()}${sb.music.drop_at_shot ? ` · drop pe cadrul ${sb.music.drop_at_shot}` : ''}` : null],
    ['Îndemnul final', sb?.cta?.text ? `${sb.cta.text}${sb.cta.url ? ` · ${sb.cta.url}` : ''}` : null],
    ['Textul postării', sb?.caption],
  ] : []

  return (
    <>
      <PageHeader title={sb?.title || 'Detaliile brief-ului'}
        subtitle="Ideea scrisă de om și brief-ul creativ scris de sistem pe baza ei."
        meta={brief && <>
          <span className="pill pill-gray">{brief.goal === 'tickets' ? 'Vânzare de bilete' : 'Lansare de piesă'}</span>
          <span>Creat {when(brief.created_at)}</span>
        </>} />
      {!brief ? <div className="card"><div className="skeleton bf-skel" /></div> : (
        <div className="bf-layout">
          {/* Coloana principală: lista etichetă–valoare, doar câmpurile completate. */}
          <section className="card bf-main">
            <dl className="bf-kv">
              {rows.filter(([, v]) => v).map(([k, v]) => (
                <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
              ))}
            </dl>
          </section>
          {/* Coloana laterală: distribuția, cu rolul, cât apare și referința internă. */}
          <aside className="card tight">
            <div className="bf-sec-head"><div><h2>Distribuția</h2></div></div>
            {(brief.cast ?? []).length === 0 ? <p className="muted small">Personajele le inventează sistemul din idee.</p> : (
              <div className="bf-people">
                {brief.cast.map((c) => (
                  <div key={c.avatar_id} className="row-line bf-person">
                    <AvatarFace name={names[c.avatar_id] ?? '?'} sheetUrl={faces[c.avatar_id]} className="bf-init" />
                    <div>
                      <b className="bf-name-row">{names[c.avatar_id] ?? 'Avatar'}{verified.has(c.avatar_id) && <VerifiedBadge size={16} />}</b>
                      <small>{[c.role, c.presence === 'all' ? 'în toate cadrele' : c.presence === 'once' ? 'o dată' : 'ocazional'].filter(Boolean).join(' · ')}</small>
                      {c.role_reference && <small>Referință internă: {c.role_reference}</small>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </aside>
        </div>
      )}
    </>
  )
}
