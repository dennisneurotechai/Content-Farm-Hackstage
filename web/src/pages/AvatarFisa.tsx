import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { initialsOf, mediaUrl, type Job } from '../lib/data'
import { CONSENT_LABEL, PRO_KINDS, SHEET_KINDS, SHEET_LABEL, SOURCE_REQUESTS, consentText, requestProPack, uploadAsset, type Asset, type AvatarRow } from '../lib/avatar'
import FilterBar from '../components/FilterBar'
import { Img as Pic } from '../components/Media'
import { Lightbox } from '../components/Safe'

type Tab = 'planse' | 'poze' | 'voce' | 'acord'

function Img({ a, ratio, onOpen }: { a: Asset; ratio: string; onOpen: (src: string, alt: string) => void }) {
  const src = mediaUrl(a.url) ?? ''
  const alt = SHEET_LABEL[a.kind] ?? a.label ?? 'Poza'
  return (
    <button type="button" className="thumb-btn" onClick={() => onOpen(src, alt)} aria-label={`${alt}, pe tot ecranul`}>
      <Pic src={src} alt={alt} style={{ width: '100%', aspectRatio: ratio, objectFit: 'cover', borderRadius: 18, display: 'block' }} />
    </button>
  )
}

// Pagina avatarului (feedback Dennis 11–12): pozele sursă și toate planșele, mari, cu deschidere pe tot ecranul;
// acordul afișat câmp cu câmp (cine, cum, data, ce_e_permis, pana_cand, regula); pachetul pe `avatar.sheet.pro`.
export default function AvatarFisa() {
  const { id } = useParams()
  const [avatar, setAvatar] = useState<AvatarRow | null | undefined>(undefined)
  const [assets, setAssets] = useState<Asset[]>([])
  const [jobs, setJobs] = useState<Job[]>([])
  const [tab, setTab] = useState<Tab>('planse')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ kind: 'error' | 'ok'; text: string } | null>(null)
  const [big, setBig] = useState<{ src: string; alt: string } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const voiceRef = useRef<HTMLInputElement>(null)
  const [target, setTarget] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!supabase || !id) return
    const [a, s, j] = await Promise.all([
      supabase.from('avatars').select('*').eq('id', id).maybeSingle(),
      supabase.from('avatar_assets').select('*').eq('avatar_id', id).order('created_at', { ascending: false }),
      supabase.from('jobs').select('*').eq('avatar_id', id).order('created_at', { ascending: false }).limit(30),
    ])
    setAvatar((a.data as AvatarRow) ?? null)
    setAssets((s.data as Asset[]) ?? [])
    setJobs((j.data as Job[]) ?? [])
  }, [id])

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

  if (avatar === undefined) return <div className="card"><div className="skeleton" style={{ height: 260 }} /></div>
  if (avatar === null) return <section className="card empty"><h2>Avatarul nu există</h2><Link to="/avatare" className="btn btn-secondary">Înapoi</Link></section>

  const sources = assets.filter((x) => x.kind === 'source_photo' && x.status !== 'rejected')
  const labeled = new Map<string, Asset>()
  for (const x of sources) if (x.label && !labeled.has(x.label)) labeled.set(x.label, x)
  const next = SOURCE_REQUESTS.find((r) => !labeled.has(r.label))
  const order = (k: string) => { const i = (SHEET_KINDS as readonly string[]).indexOf(k); return i < 0 ? 99 : i }
  const sheets = assets.filter((x) => (SHEET_KINDS as readonly string[]).includes(x.kind)).sort((a, b) => order(a.kind) - order(b.kind))
  const voices = assets.filter((x) => x.kind === 'voice_source')
  const sample = assets.find((x) => x.kind === 'voice_sample')
  const running = jobs.filter((j) => (j.type === 'avatar.sheet' || j.type === 'avatar.sheet.pro') && (j.status === 'queued' || j.status === 'running')).length
  const failed = jobs.filter((j) => j.type.startsWith('avatar.sheet') && j.status === 'failed').length
  const blocked = avatar.kind === 'artist' && !avatar.consent
  const pic = mediaUrl(avatar.sheet_url)
  const consent = avatar.consent && typeof avatar.consent === 'object' ? avatar.consent : null

  function pick(label: string) { setTarget(label); fileRef.current?.click() }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>, kind: 'source_photo' | 'voice_source') {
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

  async function review(a: Asset, status: 'approved' | 'rejected') {
    if (!supabase || !avatar) return
    await supabase.from('avatar_assets').update({ status }).eq('id', a.id)
    if (status === 'approved' && a.kind === 'sheet_detail') await supabase.from('avatars').update({ sheet_url: a.url }).eq('id', avatar.id)
    load()
  }

  return (
    <>
      <Link to="/avatare" className="crumb">Avatare</Link>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, margin: '8px 0 20px' }}>
        {pic ? <Pic src={pic} alt={avatar.name} className="face" width={72} height={72} style={{ width: 72, height: 72, cursor: 'zoom-in' }} onClick={() => setBig({ src: pic, alt: avatar.name })} />
          : <span className="initials" style={{ width: 72, height: 72, fontSize: 22 }}>{initialsOf(avatar.name)}</span>}
        <div style={{ flex: '1 1 0', minWidth: 0 }}>
          <h1 className="one-line" style={{ margin: 0 }}>{avatar.name}</h1>
          <div className="one-line muted" style={{ fontSize: 14, marginTop: 4 }}>{avatar.kind === 'artist' ? 'Artist, cu acord' : 'Personaj inventat'} · {sheets.length} planșe · {sources.length} poze</div>
        </div>
        <Link to="/briefuri/nou" className="btn btn-primary hide-mobile">Folosește în brief</Link>
      </div>

      <FilterBar value={tab} onChange={setTab} options={[['planse', `Planșe · ${sheets.length}`], ['poze', `Poze · ${sources.length}`], ['voce', 'Vocea'], ['acord', 'Acordul']]} />
      {msg && <div className={`alert ${msg.kind === 'error' ? 'alert-error' : 'alert-ok'}`} style={{ marginBottom: 16 }}>{msg.text}</div>}
      {blocked && <div className="alert alert-error" style={{ marginBottom: 16 }}>Lipsește acordul scris. Avatarul nu se poate folosi în producție.</div>}

      <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => onFile(e, 'source_photo')} />
      <input ref={voiceRef} type="file" accept="audio/*" hidden onChange={(e) => onFile(e, 'voice_source')} />

      {tab === 'planse' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <section className="card tight" style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
            <div style={{ flex: '1 1 0', minWidth: 0 }}>
              <h2 className="one-line">Pachetul de planșe</h2>
              <p className="muted small" style={{ marginTop: 4 }}>
                {running ? `Se generează ${running} planșe…` : sources.length === 0 ? 'Urcă întâi pozele.' : `${PRO_KINDS.length} planșe la calitate maximă din pozele tale.`}
                {failed > 0 && !running ? ` ${failed} au eșuat.` : ''}
              </p>
            </div>
            <button type="button" className="btn btn-primary btn-sm" disabled={busy || running > 0 || sources.length === 0 || blocked} onClick={generate}>
              {sheets.length ? 'Refă pachetul' : 'Generează'}
            </button>
          </section>
          {sheets.length > 0 && (
            <div className="clip-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 340px), 1fr))', alignItems: 'start' }}>
              {sheets.map((s) => (
                <div key={s.id} className="card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <Img a={s} ratio={s.kind === 'sheet_detail' ? '3 / 4' : s.kind === 'sheet_expressions' ? '3 / 2' : '16 / 9'} onOpen={(src, alt) => setBig({ src, alt })} />
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 4px' }}>
                    <span className="one-line" style={{ fontSize: 15, fontWeight: 600, flex: '1 1 0' }}>{SHEET_LABEL[s.kind] ?? s.kind}</span>
                    <span className={`pill pill-${s.status === 'approved' ? 'green' : s.status === 'rejected' ? 'red' : 'blue'}`}>{s.status === 'approved' ? 'Aprobată' : s.status === 'rejected' ? 'Respinsă' : 'De aprobat'}</span>
                  </div>
                  {s.status === 'pending' && (
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button type="button" className="btn btn-primary btn-sm" style={{ flex: 2 }} onClick={() => review(s, 'approved')}>Aprobă</button>
                      <button type="button" className="btn btn-secondary btn-sm" style={{ flex: 1 }} onClick={() => review(s, 'rejected')}>Respinge</button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'poze' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {next && (sources.length === 0 || labeled.size > 0) && (
            <section className="card tight" style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
              <div style={{ flex: '1 1 0', minWidth: 0 }}>
                <div className="muted small one-line">Următoarea cerere · {next.set}</div>
                <h2 style={{ fontSize: 20, marginTop: 4 }}>{next.ask}</h2>
              </div>
              <button type="button" className="btn btn-primary btn-sm" disabled={busy || blocked} onClick={() => pick(next.label)}>{busy ? 'Se urcă…' : 'Fă poza'}</button>
            </section>
          )}
          {sources.length === 0 ? <p className="muted">Nicio poză sursă încă.</p> : (
            <div className="clip-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(46%, 220px), 1fr))', gap: 12 }}>
              {sources.map((p) => <Img key={p.id} a={p} ratio="3 / 4" onOpen={(src, alt) => setBig({ src, alt })} />)}
            </div>
          )}
        </div>
      )}

      {tab === 'voce' && (
        <section className="card tight" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <h2 style={{ flex: '1 1 0' }}>Vocea</h2>
            <button type="button" className="btn btn-primary btn-sm" disabled={busy || blocked} onClick={() => voiceRef.current?.click()}>Urcă o înregistrare</button>
          </div>
          {voices.map((v) => (
            <div key={v.id} className="row-line"><span className="one-line" style={{ flex: '1 1 0', fontSize: 14 }}>{v.label}</span><audio src={mediaUrl(v.url) ?? undefined} controls preload="none" style={{ height: 36, maxWidth: '60%' }} /></div>
          ))}
          <div className="row-line"><span style={{ flex: '1 1 0' }}>Mostra de referință</span>{sample ? <audio src={mediaUrl(sample.url) ?? undefined} controls preload="none" style={{ height: 36, maxWidth: '60%' }} /> : <span className="pill pill-gray">Urmează</span>}</div>
          <div className="row-line"><span style={{ flex: '1 1 0' }}>Clona vocii</span><span className={`pill pill-${avatar.voice_id ? 'green' : 'gray'}`}>{avatar.voice_id ? 'Gata' : 'Urmează'}</span></div>
        </section>
      )}

      {tab === 'acord' && (
        <section className="card tight">
          <h2 style={{ marginBottom: 6 }}>Acordul</h2>
          {avatar.kind === 'fictional' && !consent ? <p className="muted">Personaj inventat: nu e nevoie de acord.</p>
            : !consent ? <p className="alert alert-error">Lipsește acordul scris.</p>
            : [...Object.keys(CONSENT_LABEL).filter((k) => k in consent), ...Object.keys(consent).filter((k) => !(k in CONSENT_LABEL))].map((k) => (
              <div key={k} className="row-line" style={{ alignItems: 'flex-start' }}>
                <span className="muted" style={{ flex: '0 0 120px' }}>{CONSENT_LABEL[k] ?? k}</span>
                <span style={{ flex: '1 1 0', minWidth: 0, fontWeight: 600, textAlign: 'right', overflowWrap: 'anywhere' }}>{consentText(consent[k])}</span>
              </div>
            ))}
        </section>
      )}

      {big && <Lightbox src={big.src} alt={big.alt} onClose={() => setBig(null)} />}
    </>
  )
}
