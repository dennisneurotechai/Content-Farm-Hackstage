import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import VerifiedBadge from '../components/VerifiedBadge'
import AvatarFace from '../components/AvatarFace'
import { goalLabel, isVerified, languageLabel, mediaUrl, when, type Avatar, type Brief, type EditPattern, type Prop, type ScriptFull } from '../lib/data'
import PageHeader from '../components/PageHeader'
import '../styles/briefuri.css'
import { useGallery, type GalleryItem } from '../components/Gallery'
import Icon, { type IconName } from '../components/Icon'

// Pagina /briefuri/:id/detalii, deschisă din pagina brief-ului: ideea întreagă, brief-ul creativ scris de Claude, textul postării
// ca listă etichetă–valoare, distribuția în coloana laterală (docs/17-interfata.md). Doar citește briefs, scripts, avatars
// și JSON-ul regizorului (briefs.direction_url, scris de jobul brief.direct): titlul, logline-ul și linkul la fișier.
const DIR_POLL_MS = 8000                                            // cât de des verificăm dacă JSON-ul regizorului e gata

export default function BriefDetalii() {
  const { id } = useParams()
  const [brief, setBrief] = useState<Brief | null>(null)
  const [script, setScript] = useState<ScriptFull | null>(null)
  const [names, setNames] = useState<Record<string, string>>({})
  const [verified, setVerified] = useState<Set<string>>(new Set())   // avatarele cu bifă (isVerified)
  const [faces, setFaces] = useState<Record<string, string | null>>({})   // portretul fiecărui avatar (sheet_url)
  const [styleOf, setStyleOf] = useState<Record<string, EditPattern>>({})   // stilurile bifate: eticheta și iconița din edit_patterns
  const [props, setProps] = useState<Prop[]>([])   // recuzita aleasă pe brief
  const gallery = useGallery()                     // galeria pe tot ecranul, cu săgeți (recuzită și referințe)
  const [dir, setDir] = useState<{ title?: string; logline?: string } | null>(null)   // rezumatul din JSON-ul regizorului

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
      if ((br?.props ?? []).length) {
        const { data } = await sb.from('props').select('*').in('id', br!.props!)
        setProps((data as Prop[]) ?? [])
      }
      const st = br?.edit_styles ?? []
      if (st.length) {
        const { data } = await sb.from('edit_patterns').select('*').in('id', st)
        setStyleOf(Object.fromEntries(((data as EditPattern[]) ?? []).map((p) => [p.id, p])))
      }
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

  // Cât regizorul încă scrie (direction_url gol), reverificăm la DIR_POLL_MS; când apare, citim titlul și logline-ul din fișier
  const dirUrl = mediaUrl(brief?.direction_url ?? null)
  // Listele galeriei: pozele recuzitei și referințele care sunt imagini (PDF-urile se deschid ca link)
  const propItems: GalleryItem[] = props.map((p) => ({ src: mediaUrl(p.image_url) ?? '', alt: p.name }))
  const refItems: GalleryItem[] = (brief?.refs ?? []).filter((r) => r.type.startsWith('image/')).map((r) => ({ src: mediaUrl(r.path) ?? '', alt: r.note ? `${r.name} · ${r.note}` : r.name }))
  useEffect(() => {
    if (!supabase || !id || !brief || brief.direction_url) return
    const t = window.setInterval(async () => {
      const { data } = await supabase!.from('briefs').select('direction_url').eq('id', id).maybeSingle()
      if (data?.direction_url) setBrief((b) => (b ? { ...b, direction_url: data.direction_url } : b))
    }, DIR_POLL_MS)
    return () => window.clearInterval(t)
  }, [id, brief])
  useEffect(() => {
    if (!dirUrl) return
    fetch(dirUrl, { cache: 'no-store' }).then((r) => r.json()).then((j) => setDir({ title: j?.direction?.title, logline: j?.direction?.logline })).catch(() => setDir({}))
  }, [dirUrl])

  const sb = script?.storyboard
  const rows: [string, string | null | undefined][] = brief ? [
    ['Ideea', brief.subject],
    ['Scopul', goalLabel(brief)],
    ['Tema', brief.theme],
    ['Linkul de bilet', brief.ticket_url],
    ['Limba', languageLabel(brief.language)],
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
          <span className="pill pill-gray">{goalLabel(brief)}</span>
          <span>Creat {when(brief.created_at)}</span>
        </>} />
      {!brief ? <div className="card"><div className="skeleton bf-skel" /></div> : (
        <div className="bf-layout">
          <div className="bf-main">
            {/* Regia: interpretarea brief-ului de către regizor (JSON), cu linkul la fișier */}
            <section className="card tight bf-direction" aria-labelledby="dir-title">
              <div className="bf-sec-head">
                <div><h2 id="dir-title">Regia</h2><p>Brief-ul interpretat de regizor și scenarist, ca JSON.</p></div>
                {!dirUrl && <span className="pill pill-gray">Se scrie</span>}
              </div>
              {dirUrl ? (
                <>
                  {dir?.title && <div className="bf-dir-title">{dir.title}</div>}
                  {dir?.logline && <p className="muted">{dir.logline}</p>}
                  <div className="bf-dir-actions">
                    <a className="btn btn-secondary btn-sm" href={dirUrl} target="_blank" rel="noreferrer"><Icon name="external" size={16} />Deschide JSON-ul</a>
                    <a className="btn btn-secondary btn-sm" href={`${dirUrl}?download=regie-${brief.id.slice(0, 8)}.json`}><Icon name="download" size={16} />Descarcă</a>
                  </div>
                </>
              ) : <p className="muted small">Regizorul citește brief-ul; planul apare aici în aproximativ un minut.</p>}
            </section>
            {/* Stilurile de editare bifate și materialele de referință, dacă există */}
            {/* Recuzita aleasă: poza și numele fiecărui obiect */}
            {props.length > 0 && (
              <section className="card tight">
                <div className="bf-sec-head"><div><h2>Recuzita</h2></div></div>
                <div className="bf-props">{props.map((p) => (
                  <button key={p.id} type="button" className="bf-prop" title={p.description ?? p.name} onClick={() => gallery.open(propItems, propItems.findIndex((x) => x.src === mediaUrl(p.image_url)))}><span className="bf-prop-img"><img src={mediaUrl(p.image_url) ?? undefined} alt="" loading="lazy" /></span><span className="bf-prop-name one-line">{p.name}</span></button>
                ))}</div>
              </section>
            )}
            {((brief.edit_styles ?? []).length > 0 || (brief.refs ?? []).length > 0) && (
              <section className="card tight">
                {(brief.edit_styles ?? []).length > 0 && <>
                  <div className="bf-sec-head"><div><h2>Stilul de editare</h2></div></div>
                  <div className="bf-es-chips">{brief.edit_styles.map((id) => <span key={id} className="cat-chip on"><Icon name={(styleOf[id]?.icon ?? 'check') as IconName} size={15} />{styleOf[id]?.label ?? id}</span>)}</div>
                </>}
                {(brief.refs ?? []).length > 0 && <>
                  <div className="bf-sec-head bf-sec-gap"><div><h2>Materiale de referință</h2></div></div>
                  <div className="bf-refs">{brief.refs.map((r) => (
                    <a key={r.path} className="soft on-soft bf-ref" href={mediaUrl(r.path) ?? undefined} target="_blank" rel="noreferrer"
                      onClick={(e) => { const i = refItems.findIndex((x) => x.src === mediaUrl(r.path)); if (i >= 0) { e.preventDefault(); gallery.open(refItems, i) } }}>
                      <span className="bf-ref-thumb" aria-hidden="true">{r.type.startsWith('image/') ? <img src={mediaUrl(r.path) ?? undefined} alt="" loading="lazy" /> : <Icon name="doc" size={22} />}</span>
                      <span className="bf-ref-body"><b className="one-line">{r.name}</b><small>{r.note || 'Fără notă'}</small></span>
                    </a>
                  ))}</div>
                </>}
              </section>
            )}
            {/* Lista etichetă–valoare, doar câmpurile completate. */}
            <section className="card">
              <dl className="bf-kv">
                {rows.filter(([, v]) => v).map(([k, v]) => (
                  <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
                ))}
              </dl>
            </section>
          </div>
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
      {gallery.node}
    </>
  )
}
