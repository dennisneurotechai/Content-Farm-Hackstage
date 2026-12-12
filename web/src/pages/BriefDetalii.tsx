import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { when, type Brief, type ScriptFull } from '../lib/data'

// Pagina secundară a brief-ului: ideea întreagă, brief-ul creativ scris de Claude, distribuția, textul postării.
export default function BriefDetalii() {
  const { id } = useParams()
  const [brief, setBrief] = useState<Brief | null>(null)
  const [script, setScript] = useState<ScriptFull | null>(null)
  const [names, setNames] = useState<Record<string, string>>({})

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
        const { data } = await sb.from('avatars').select('id, name').in('id', ids)
        setNames(Object.fromEntries(((data as { id: string; name: string }[]) ?? []).map((a) => [a.id, a.name])))
      }
    })
  }, [id])

  const sb = script?.storyboard
  const rows: [string, string | null | undefined][] = brief ? [
    ['Ideea de la om', brief.subject],
    ['Scopul', brief.goal === 'tickets' ? 'Vânzare de bilete' : 'Lansare de piesă'],
    ['Tema', brief.theme],
    ['Linkul de bilet', brief.ticket_url],
    ['Limba', brief.language === 'en' ? 'Engleză' : 'Română'],
    ['Cârligul, primele 2 s', sb?.hook],
    ['Limbajul vizual', sb?.visual_language ? [sb.visual_language.palette, sb.visual_language.light, sb.visual_language.film, sb.visual_language.lenses].filter(Boolean).join(' · ') : null],
    ['Muzica', sb?.music?.asset ? `${sb.music.asset.split('/').pop()}${sb.music.drop_at_shot ? ` · drop pe cadrul ${sb.music.drop_at_shot}` : ''}` : null],
    ['CTA', sb?.cta?.text ? `${sb.cta.text}${sb.cta.url ? ` · ${sb.cta.url}` : ''}` : null],
    ['Textul postării', sb?.caption],
    ['Creat', when(brief.created_at)],
  ] : []

  return (
    <>
      <Link to={`/briefuri/${id}`} className="crumb">Înapoi la producție</Link>
      <div className="title-row" style={{ marginTop: 8 }}><div><h1>Detaliile brief-ului</h1></div></div>
      {!brief ? <div className="card"><div className="skeleton" style={{ height: 200 }} /></div> : (
        <div className="cols">
          <section className="card tight col-main" style={{ gap: 0 }}>
            {rows.filter(([, v]) => v).map(([k, v]) => (
              <div key={k} className="row-line" style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
                <span className="muted" style={{ flex: '0 0 170px', fontSize: 13, fontWeight: 600 }}>{k}</span>
                <span style={{ flex: '1 1 260px', fontSize: 15, lineHeight: 1.45, overflowWrap: 'anywhere' }}>{v}</span>
              </div>
            ))}
          </section>
          <aside className="card tight col-side">
            <h2 style={{ marginBottom: 6 }}>Distribuția</h2>
            {(brief.cast ?? []).length === 0 && <p className="muted small">Personajele le inventează sistemul din idee.</p>}
            {(brief.cast ?? []).map((c) => (
              <div key={c.avatar_id} className="row-line" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}>
                <b>{names[c.avatar_id] ?? 'Avatar'}</b>
                <span className="muted small">{[c.role, c.presence === 'all' ? 'în toate cadrele' : c.presence === 'once' ? 'o dată' : 'ocazional'].filter(Boolean).join(' · ')}</span>
                {c.role_reference && <span className="muted small">Referință internă: {c.role_reference}</span>}
              </div>
            ))}
          </aside>
        </div>
      )}
    </>
  )
}
