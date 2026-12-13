// Fișa unui avatar (/avatare/:id), feedback Dennis 11–12: antetul cu numele și portretul mic, „Folosește în brief”,
// apoi filele Planșe, Poze, Vocea, Acordul. Planșele într-o grilă regulată (portretul mare), pozele sursă cu cererea următoare,
// vocea și stilul de editing (avatars.edit_style, docs/16 secțiunea 2), acordul câmp cu câmp.
// Citește avatars, avatar_assets și jobs (cu abonare la schimbări); scrie doar prin acțiunile existente:
// urcarea pozelor și a înregistrărilor, „Refă pachetul” (joburi avatar.sheet.pro), aprobarea sau respingerea unei planșe.
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { initialsOf, isVerified, mediaUrl, type Job } from '../lib/data'
import { CONSENT_LABEL, PRO_KINDS, SHEET_KINDS, SHEET_LABEL, SOURCE_REQUESTS, consentText, requestProPack, uploadAsset, type Asset, type AvatarRow } from '../lib/avatar'
import { Img as Pic } from '../components/Media'
import { useGallery, type GalleryItem } from '../components/Gallery'
import PageHeader from '../components/PageHeader'
import VerifiedBadge from '../components/VerifiedBadge'
import Icon, { type IconName } from '../components/Icon'
import '../styles/avatare.css'

type Tab = 'planse' | 'poze' | 'voce' | 'stil' | 'acord'   // „Stilul” e fila lui, separată de voce (Cristian, 13 dec)
// Coloana avatars.edit_style (jsonb, null = presetul implicit) vine prin select('*'); tipul comun AvatarRow încă nu o are.
type AvatarFull = AvatarRow & { edit_style?: Record<string, unknown> | null }
type Open = (src: string, alt: string) => void

// Starea unei planșe: verde aprobată, roșu respinsă, chihlimbar de aprobat (docs/17, culorile pastilelor).
const REVIEW: Record<Asset['status'], [string, string]> = { approved: ['green', 'Aprobată'], rejected: ['red', 'Respinsă'], pending: ['amber', 'De aprobat'] }

// Formatul românesc al numerelor din stilul de editing (virgulă zecimală).
const fmt = (n: number, d = 1) => n.toLocaleString('ro-RO', { maximumFractionDigits: d })
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null)

// Numele omenești pentru valorile din edit_style; ce nu e aici se afișează cu „_” înlocuit de spațiu.
const WORDS: Record<string, string> = {
  cut: 'tăietură simplă', whip: 'trecere rapidă', zoom_in: 'zoom', zoom_out: 'zoom înapoi', flash: 'flash',
  word_by_word: 'cuvânt cu cuvânt', lower_third: 'în treimea de jos', center: 'la mijloc', upper: 'majuscule', lower: 'litere mici',
  warm: 'cald', cold: 'rece', neutral: 'neutru', hard_cut: 'tăietură simplă', fara: 'fără', none: 'fără',
}
const word = (v: unknown) => (typeof v === 'string' ? WORDS[v] ?? v.replace(/_/g, ' ') : '')

// Un rând din rezumatul stilului: eticheta, valoarea, iconița și dacă e text lung (începutul, finalul: bloc lat)
type StyleRow = { label: string; value: string; icon: IconName; long?: boolean }

// Iconița fiecărui câmp din acord (cheile din CONSENT_LABEL)
const CONSENT_ICON: Record<string, IconName> = { cine: 'user', cum: 'doc', data: 'clock', ce_e_permis: 'check', pana_cand: 'clock', regula: 'warn' }

// Rezumatul stilului de editing, citit tolerant (orice câmp poate lipsi), fără chei interne pe ecran.
function styleRows(st: Record<string, unknown>): StyleRow[] {
  const rows: StyleRow[] = []
  const cut = num(st.cut_avg_s)
  if (cut != null) rows.push({ label: 'Ritmul', value: `o tăietură la ${fmt(cut)} s`, icon: 'clock' })
  const beat = num(st.cuts_on_beat)
  if (beat != null) rows.push({ label: 'Pe muzică', value: `${fmt(beat <= 1 ? beat * 100 : beat, 0)}% din tăieturi`, icon: 'music' })
  const tr = obj(st.transitions)
  if (tr) {
    const top = Object.entries(tr).filter(([, v]) => num(v) != null).sort((a, b) => (b[1] as number) - (a[1] as number)).slice(0, 2)
    if (top.length) rows.push({ label: 'Tranziții', value: top.map(([k, v]) => `${word(k)} ${fmt((v as number) <= 1 ? (v as number) * 100 : (v as number), 0)}%`).join(', '), icon: 'scissors' })
  }
  const cap = obj(st.captions)
  if (cap) {
    const parts = [word(cap.style), word(cap.position), word(cap.case)].filter(Boolean)
    if (parts.length) rows.push({ label: 'Subtitrări', value: parts.join(', '), icon: 'list' })
  }
  if (typeof st.hook === 'string' && st.hook) rows.push({ label: 'Începutul', value: st.hook, icon: 'play', long: true })
  if (typeof st.ending === 'string' && st.ending) rows.push({ label: 'Finalul', value: st.ending, icon: 'film', long: true })
  return rows
}

// O planșă din grilă: imaginea în cadrul comun (deschidere pe tot ecranul), legenda, starea și, dacă e nouă, aprobarea.
function SheetCard({ a, onOpen, onReview }: { a: Asset; onOpen: Open; onReview: (a: Asset, s: 'approved' | 'rejected') => void }) {
  const src = mediaUrl(a.url) ?? ''
  const label = SHEET_LABEL[a.kind] ?? 'Planșă'
  const [tone, text] = REVIEW[a.status] ?? REVIEW.pending
  const cls = a.kind === 'sheet_detail' ? ' is-portrait' : a.kind === 'sheet_expressions' ? ' is-wide' : ''
  return (
    <article className={`av-sheet${cls}`}>
      <button type="button" className="av-sheet-media" onClick={() => onOpen(src, label)} aria-label={`${label}, pe tot ecranul`}>
        {/* Portretul e piesa mare: originalul, nu miniatura, ca să nu fie neclar. */}
        <Pic src={src} alt={label} thumb={a.kind !== 'sheet_detail'} />
      </button>
      <div className="av-sheet-caption">
        <span className="one-line">{label}</span>
        <span className={`pill pill-${tone}`}>{text}</span>
      </div>
      {a.status === 'pending' && (
        <div className="av-sheet-review">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => onReview(a, 'rejected')}><Icon name="close" size={16} />Respinge</button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => onReview(a, 'approved')}><Icon name="check" size={16} />Aprobă</button>
        </div>
      )}
    </article>
  )
}

// Pagina fișei: încarcă avatarul, materialele și joburile lui, apoi le reîncarcă la orice schimbare din bază.
export default function AvatarFisa() {
  const { id } = useParams()
  const [avatar, setAvatar] = useState<AvatarFull | null | undefined>(undefined)
  const [assets, setAssets] = useState<Asset[]>([])
  const [jobs, setJobs] = useState<Job[]>([])
  const [tab, setTab] = useState<Tab>('planse')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ kind: 'error' | 'ok'; text: string } | null>(null)
  const gallery = useGallery()   // galeria pe tot ecranul, cu săgeți (planșe și poze)
  const fileRef = useRef<HTMLInputElement>(null)
  const voiceRef = useRef<HTMLInputElement>(null)
  const [target, setTarget] = useState<string | null>(null)

  // Interogările neschimbate: select('*') pe avatars aduce și edit_style.
  const load = useCallback(async () => {
    if (!supabase || !id) return
    const [a, s, j] = await Promise.all([
      supabase.from('avatars').select('*').eq('id', id).maybeSingle(),
      supabase.from('avatar_assets').select('*').eq('avatar_id', id).order('created_at', { ascending: false }),
      supabase.from('jobs').select('*').eq('avatar_id', id).order('created_at', { ascending: false }).limit(30),
    ])
    setAvatar((a.data as AvatarFull) ?? null)
    setAssets((s.data as Asset[]) ?? [])
    setJobs((j.data as Job[]) ?? [])
  }, [id])

  // Abonarea la avatar_assets și jobs: planșele noi și stările joburilor apar fără reîncărcarea paginii.
  useEffect(() => {
    const sb = supabase
    if (!sb) return
    load()
    const ch = sb.channel('avatar-' + id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'avatar_assets' }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'jobs' }, () => load())
      .subscribe()
    return () => { sb.removeChannel(ch) }
  }, [id, load])

  if (avatar === undefined) return <div className="card" aria-busy="true"><div className="skeleton av-skeleton-fisa" /></div>
  if (avatar === null) return (
    <section className="card empty">
      <span className="bubble"><Icon name="user" size={30} /></span>
      <h2>Avatarul nu există</h2>
      <p className="muted">Poate a fost șters sau adresa e greșită.</p>
      <Link to="/avatare" className="btn btn-secondary"><Icon name="back" size={16} />Înapoi la avatare</Link>
    </section>
  )

  // Materialele, pe grupe: pozele sursă bune (cu eticheta cererii), planșele în ordinea pachetului, vocea.
  const sources = assets.filter((x) => x.kind === 'source_photo' && x.status !== 'rejected')
  const labeled = new Map<string, Asset>()
  for (const x of sources) if (x.label && !labeled.has(x.label)) labeled.set(x.label, x)
  const next = SOURCE_REQUESTS.find((r) => !labeled.has(r.label))
  const order = (k: string) => { const i = (SHEET_KINDS as readonly string[]).indexOf(k); return i < 0 ? 99 : i }
  const sheets = assets.filter((x) => (SHEET_KINDS as readonly string[]).includes(x.kind)).sort((a, b) => order(a.kind) - order(b.kind))
  const voices = assets.filter((x) => x.kind === 'voice_source')
  const sample = assets.find((x) => x.kind === 'voice_sample')
  // Joburile pachetului: câte rulează acum și câte au eșuat (mesajul din cardul pachetului).
  const running = jobs.filter((j) => (j.type === 'avatar.sheet' || j.type === 'avatar.sheet.pro') && (j.status === 'queued' || j.status === 'running')).length
  const failed = jobs.filter((j) => j.type.startsWith('avatar.sheet') && j.status === 'failed').length
  const blocked = avatar.kind === 'artist' && !avatar.consent
  const pic = mediaUrl(avatar.sheet_url)
  const consent = avatar.consent && typeof avatar.consent === 'object' ? avatar.consent : null
  const style = obj(avatar.edit_style)
  const styleList = style ? styleRows(style) : []
  const reels = style ? num(style.source_reels) : null
  // Listele galeriei: planșele și pozele sursă; clicul pe una deschide lista ei, la poziția ei
  const sheetItems: GalleryItem[] = sheets.map((x) => ({ src: mediaUrl(x.url) ?? '', alt: SHEET_LABEL[x.kind] ?? 'Planșă' }))
  const photoItems: GalleryItem[] = sources.map((p, i) => ({ src: mediaUrl(p.url) ?? '', alt: SOURCE_REQUESTS.find((r) => r.label === p.label)?.ask ?? `Poza ${i + 1}` }))
  const open: Open = (src) => {
    const list = sheetItems.some((x) => x.src === src) ? sheetItems : photoItems
    gallery.open(list, list.findIndex((x) => x.src === src))
  }

  function pick(label: string) { setTarget(label); fileRef.current?.click() }

  // Urcarea unei poze sau a unei înregistrări de voce (neschimbată).
  async function onFile(e: ChangeEvent<HTMLInputElement>, kind: 'source_photo' | 'voice_source') {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !avatar) return
    setBusy(true)
    setMsg(null)
    try {
      await uploadAsset(avatar.id, kind, kind === 'voice_source' ? `voice_${voices.length + 1}` : (target ?? 'extra'), file)
      setMsg({ kind: 'ok', text: kind === 'voice_source' ? 'Înregistrarea a urcat.' : 'Poza a urcat.' })
      load()
    } catch (er) { setMsg({ kind: 'error', text: 'Nu a urcat: ' + (er as Error).message }) }
    setBusy(false)
  }

  // „Refă pachetul” / „Generează”: pune joburile avatar.sheet.pro pe coadă, cu pozele sursă ca referințe (costă bani).
  async function generate() {
    if (!avatar) return
    setBusy(true)
    setMsg(null)
    try {
      await requestProPack(avatar, sources.map((p) => p.url))
      setMsg({ kind: 'ok', text: 'Pachetul se generează la calitate maximă: portretul, fața, corpul, expresiile. Apar aici pe rând.' })
      load()
    } catch (er) { setMsg({ kind: 'error', text: 'Nu a pornit: ' + (er as Error).message }) }
    setBusy(false)
  }

  // Aprobarea sau respingerea unei planșe; portretul aprobat devine poza avatarului (avatars.sheet_url).
  async function review(a: Asset, status: 'approved' | 'rejected') {
    if (!supabase || !avatar) return
    await supabase.from('avatar_assets').update({ status }).eq('id', a.id)
    if (status === 'approved' && a.kind === 'sheet_detail') await supabase.from('avatars').update({ sheet_url: a.url }).eq('id', avatar.id)
    load()
  }

  // Filele fișei, fiecare cu iconița ei
  const tabs: [Tab, string, number | null, IconName][] = [['planse', 'Planșe', sheets.length, 'layers'], ['poze', 'Poze', sources.length, 'image'],
    ['voce', 'Vocea', null, 'mic'], ['stil', 'Stilul', null, 'scissors'], ['acord', 'Acordul', null, 'check']]

  return (
    <>
      <PageHeader
        title={
          <span className="av-title">
            {/* Portretul e decorativ aici (alt gol): numele e textul titlului. */}
            {pic ? <Pic src={pic} alt="" className="av-title-pic" width={48} height={48} />
              : <span className="initials av-title-initials" aria-hidden="true">{initialsOf(avatar.name)}</span>}
            <span className="one-line">{avatar.name}</span>
            {/* bifa de verificat: artist real cu acord scris */}
            {isVerified(avatar) && <VerifiedBadge size={26} />}
          </span>
        }
        meta={<>
          <span className="pill pill-gray">{avatar.kind === 'artist' ? 'Artist' : 'Personaj inventat'}</span>
          {avatar.kind === 'artist' && <span className={`pill pill-${blocked ? 'red' : 'green'}`}>{blocked ? 'Fără acord' : 'Cu acord scris'}</span>}
          <span>{sheets.length} {sheets.length === 1 ? 'planșă' : 'planșe'} · {sources.length} {sources.length === 1 ? 'poză' : 'poze'}</span>
        </>}
        actions={<Link to="/briefuri/nou" className="btn btn-primary"><Icon name="arrow" size={16} />Folosește în brief</Link>}
      />

      {/* Filele interne: un singur rând de control sub antet. */}
      <div className="av-tabs">
        <div className="tabs" role="tablist" aria-label="Secțiunile fișei">
          {tabs.map(([k, l, n, ic]) => (
            <button key={k} type="button" role="tab" id={`tab-${k}`} aria-selected={tab === k} aria-controls="av-panel" className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
              <Icon name={ic} size={16} />{l}{n != null && <b>{n}</b>}
            </button>
          ))}
        </div>
      </div>

      {msg && <div className={`alert ${msg.kind === 'error' ? 'alert-error' : 'alert-ok'} av-alert`} role="status">{msg.text}</div>}
      {blocked && <div className="alert alert-error av-alert">Lipsește acordul scris. Avatarul nu se poate folosi în producție.</div>}

      {/* Selectoarele de fișiere, ascunse; le deschid „Fă poza” și „Urcă o înregistrare”. */}
      <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => onFile(e, 'source_photo')} />
      <input ref={voiceRef} type="file" accept="audio/*" hidden onChange={(e) => onFile(e, 'voice_source')} />

      <div id="av-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === 'planse' && (
          <div className="av-stack">
            <section className="card tight av-action">
              <div className="av-action-text">
                <h2 className="one-line">Pachetul de planșe</h2>
                <p className="muted small">
                  {running ? `Se generează ${running} ${running === 1 ? 'planșă' : 'planșe'}…` : sources.length === 0 ? 'Urcă întâi pozele.' : `${PRO_KINDS.length} planșe la calitate maximă din pozele tale.`}
                  {failed > 0 && !running ? ` ${failed} au eșuat.` : ''}
                </p>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" disabled={busy || running > 0 || sources.length === 0 || blocked} onClick={generate}>
                {sheets.length ? 'Refă pachetul' : 'Generează'}
              </button>
            </section>
            {sheets.length > 0 ? (
              <div className="av-sheets">
                {sheets.map((s) => <SheetCard key={s.id} a={s} onOpen={open} onReview={review} />)}
              </div>
            ) : (
              <section className="card empty">
                <span className="bubble"><Icon name="user" size={30} /></span>
                <h2>Nicio planșă încă</h2>
                <p className="muted">Planșele se fac din pozele sursă: portretul, fața, corpul întreg și expresiile.</p>
              </section>
            )}
          </div>
        )}

        {tab === 'poze' && (
          <div className="av-stack">
            {next && (sources.length === 0 || labeled.size > 0) && (
              <section className="card tight av-action">
                <div className="av-action-text">
                  <span className="muted small one-line">Următoarea poză · {next.set}</span>
                  <h2 className="av-action-ask">{next.ask}</h2>
                </div>
                <button type="button" className="btn btn-primary btn-sm" disabled={busy || blocked} onClick={() => pick(next.label)}><Icon name="image" size={16} />{busy ? 'Se urcă…' : 'Fă poza'}</button>
              </section>
            )}
            {sources.length === 0 ? (
              <section className="card empty">
                <span className="bubble"><Icon name="user" size={30} /></span>
                <h2>Nicio poză sursă încă</h2>
                <p className="muted">Ghidul cere pozele pe rând: corpul, fața, expresiile, detaliile.</p>
              </section>
            ) : (
              <div className="av-photos">
                {sources.map((p, i) => {
                  const src = mediaUrl(p.url) ?? ''
                  const alt = SOURCE_REQUESTS.find((r) => r.label === p.label)?.ask ?? `Poza ${i + 1}`
                  return (
                    <button key={p.id} type="button" className="av-photo" onClick={() => open(src, alt)} aria-label={`${alt} Pe tot ecranul.`}>
                      <Pic src={src} alt={alt} />
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {tab === 'voce' && (
          // Vocea, pe toată lățimea: înregistrările urcate, mostra de referință, clona.
          <section className="card tight">
            <div className="av-card-head">
              <h2>Vocea</h2>
              <button type="button" className="btn btn-primary btn-sm" disabled={busy || blocked} onClick={() => voiceRef.current?.click()}><Icon name="upload" size={16} />Urcă o înregistrare</button>
            </div>
            <p className="av-card-lead">Înregistrări curate, fără muzică, din care se face clona vocii.</p>
            {voices.map((v, i) => (
              <div key={v.id} className="row-line">
                <span className="av-row-ico"><Icon name="mic" size={16} /></span>
                <span className="av-row-label one-line">Înregistrarea {voices.length - i}</span>
                <audio className="av-audio" src={mediaUrl(v.url) ?? undefined} controls preload="none" aria-label={`Înregistrarea ${voices.length - i}`} />
              </div>
            ))}
            <div className="row-line">
              <span className="av-row-ico"><Icon name="activity" size={16} /></span>
              <span className="av-row-label">Mostra de referință</span>
              {sample ? <audio className="av-audio" src={mediaUrl(sample.url) ?? undefined} controls preload="none" aria-label="Mostra de referință" /> : <span className="pill pill-gray">Urmează</span>}
            </div>
            <div className="row-line">
              <span className="av-row-ico"><Icon name="user" size={16} /></span>
              <span className="av-row-label">Clona vocii</span>
              <span className={`pill pill-${avatar.voice_id ? 'green' : 'gray'}`}>{avatar.voice_id ? 'Gata' : 'Urmează'}</span>
            </div>
          </section>
        )}

        {tab === 'stil' && (
          // Stilul de editing (avatars.edit_style), pe toată lățimea: cifrele în plăci, începutul și finalul în blocuri late.
          <section className="card tight" aria-labelledby="style-title">
            <h2 id="style-title" className="av-h2">Stilul de editing</h2>
            {style && styleList.length > 0 ? (
              <>
                <p className="av-card-lead">{reels != null ? `Învățat din ${fmt(reels, 0)} ${reels === 1 ? 'clip' : 'clipuri'} ale artistului. Regizorul îl aplică întreg la hype și anunțuri, doar în parte la povești.` : 'Învățat din clipurile artistului.'}</p>
                <div className="av-style">
                  {styleList.map((r) => (
                    <div key={r.label} className={`av-style-tile${r.long ? ' is-long' : ''}`}>
                      <span className="av-style-label"><Icon name={r.icon} size={16} />{r.label}</span>
                      <span className="av-style-value">{r.value}</span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="av-style-empty">
                <b>Nu e învățat încă</b>
                <span>Până atunci, montajul folosește stilul implicit.</span>
              </div>
            )}
          </section>
        )}

        {tab === 'acord' && (
          <section className="card tight" aria-labelledby="consent-title">
            <h2 id="consent-title" className="av-h2">Acordul</h2>
            {avatar.kind === 'fictional' && !consent ? <p className="muted av-card-lead">Personaj inventat: nu e nevoie de acord.</p>
              : !consent ? <p className="alert alert-error">Lipsește acordul scris.</p>
              : (
                <dl className="av-dl">
                  {[...Object.keys(CONSENT_LABEL).filter((k) => k in consent), ...Object.keys(consent).filter((k) => !(k in CONSENT_LABEL))].map((k) => (
                    <div key={k} className="av-kv"><dt><Icon name={CONSENT_ICON[k] ?? 'doc'} size={16} />{CONSENT_LABEL[k] ?? k.replace(/_/g, ' ')}</dt><dd>{consentText(consent[k])}</dd></div>
                  ))}
                </dl>
              )}
          </section>
        )}
      </div>

      {gallery.node}
    </>
  )
}
