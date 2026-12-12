import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { initialsOf, mediaUrl, type Job } from '../lib/data'
import { SHEET_KINDS, SHEET_LABEL, SOURCE_REQUESTS, requestSheets, uploadAsset, type Asset, type AvatarRow } from '../lib/avatar'

type Tab = 'poze' | 'planse' | 'voce' | 'acord'

// Fișa avatarului și ghidul pas cu pas (Avatar-ghid, Avatar-fisa, m-Avatar-planse, m-Avatar-voce):
// pozele cerute pe rând → avatar_assets (source_photo), planșele pe motor (avatar.sheet), aprobare pe fiecare, vocea.
export default function AvatarFisa() {
  const { id } = useParams()
  const [avatar, setAvatar] = useState<AvatarRow | null | undefined>(undefined)
  const [assets, setAssets] = useState<Asset[]>([])
  const [jobs, setJobs] = useState<Job[]>([])
  const [tab, setTab] = useState<Tab>('poze')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ kind: 'error' | 'ok'; text: string } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const voiceRef = useRef<HTMLInputElement>(null)
  const [target, setTarget] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!supabase || !id) return
    const [a, s, j] = await Promise.all([
      supabase.from('avatars').select('*').eq('id', id).maybeSingle(),
      supabase.from('avatar_assets').select('*').eq('avatar_id', id).order('created_at', { ascending: false }),
      supabase.from('jobs').select('*').eq('avatar_id', id).order('created_at', { ascending: false }).limit(20),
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

  const photos = new Map<string, Asset>()
  for (const x of assets) if (x.kind === 'source_photo' && x.status !== 'rejected' && x.label && !photos.has(x.label)) photos.set(x.label, x)
  const next = SOURCE_REQUESTS.find((r) => !photos.has(r.label))
  const sheets = assets.filter((x) => (SHEET_KINDS as readonly string[]).includes(x.kind))
  const approvedSheets = new Set(sheets.filter((x) => x.status === 'approved').map((x) => x.kind))
  const voices = assets.filter((x) => x.kind === 'voice_source')
  const sample = assets.find((x) => x.kind === 'voice_sample')
  const running = jobs.filter((j) => j.type === 'avatar.sheet' && (j.status === 'queued' || j.status === 'running')).length
  const failedSheets = jobs.filter((j) => j.type === 'avatar.sheet' && j.status === 'failed').length
  const pct = Math.round(((photos.size / SOURCE_REQUESTS.length) * 0.6 + (approvedSheets.size / SHEET_KINDS.length) * 0.4) * 100)
  const blocked = avatar.kind === 'artist' && !avatar.consent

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
    } catch (er) {
      setMsg({ kind: 'error', text: 'Nu a urcat: ' + (er as Error).message })
    }
    setBusy(false)
  }

  async function generate() {
    if (!avatar) return
    setBusy(true)
    setMsg(null)
    try {
      const refs = ['body_front', 'face_front', 'face_34_left', 'face_34_right', 'body_left'].map((l) => photos.get(l)?.url).filter(Boolean) as string[]
      await requestSheets(avatar.id, refs.length ? refs : [...photos.values()].map((p) => p.url))
      setMsg({ kind: 'ok', text: 'Planșele se generează pe motorul nostru. Apar aici una câte una.' })
      load()
    } catch (er) {
      setMsg({ kind: 'error', text: 'Nu au pornit: ' + (er as Error).message })
    }
    setBusy(false)
  }

  async function review(a: Asset, status: 'approved' | 'rejected') {
    if (!supabase || !avatar) return
    await supabase.from('avatar_assets').update({ status }).eq('id', a.id)
    if (status === 'approved' && a.kind === 'sheet_general') await supabase.from('avatars').update({ sheet_url: a.url }).eq('id', avatar.id)
    load()
  }

  return (
    <>
      <Link to="/avatare" className="crumb">Avatare</Link>
      <div style={{ display: 'flex', alignItems: 'center', gap: 20, margin: '8px 0 24px', flexWrap: 'wrap' }}>
        <span className="initials" style={{ width: 72, height: 72, fontSize: 22 }}>{initialsOf(avatar.name)}</span>
        <div style={{ flex: '1 1 300px' }}>
          <h1 style={{ marginBottom: 8 }}>{avatar.name}</h1>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <span className={`pill pill-${avatar.kind === 'artist' ? 'gray' : 'blue'}`}>{avatar.kind === 'artist' ? 'Persoană reală' : 'Personaj inventat'}</span>
            <span className={`pill pill-${pct >= 80 ? 'green' : 'gray'}`}>Consistență {pct}%</span>
            {blocked && <span className="pill pill-red">Blocat fără acord</span>}
          </div>
        </div>
        <Link to="/briefuri/nou" className="btn btn-primary">Folosește în brief</Link>
      </div>

      <div style={{ height: 6, borderRadius: 999, background: 'rgba(7,11,30,0.08)', marginBottom: 20 }}><div style={{ height: 6, borderRadius: 999, background: 'var(--royal)', width: `${pct}%`, transition: 'width 0.4s' }} /></div>

      <div className="seg" style={{ marginBottom: 20 }}>
        {([['poze', `Poze · ${photos.size}/${SOURCE_REQUESTS.length}`], ['planse', `Planșe · ${approvedSheets.size}/${SHEET_KINDS.length}`], ['voce', 'Vocea'], ['acord', 'Acordul']] as [Tab, string][]).map(([k, l]) => (
          <button key={k} type="button" className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      {msg && <div className={`alert ${msg.kind === 'error' ? 'alert-error' : 'alert-ok'}`} style={{ marginBottom: 16 }}>{msg.text}</div>}

      <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => onFile(e, 'source_photo')} />
      <input ref={voiceRef} type="file" accept="audio/*" hidden onChange={(e) => onFile(e, 'voice_source')} />

      {tab === 'poze' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {next ? (
            <section className="card" style={{ display: 'flex', gap: 24, alignItems: 'center', flexWrap: 'wrap' }}>
              <div style={{ flex: '1 1 320px' }}>
                <div className="muted small" style={{ marginBottom: 6 }}>Cererea {SOURCE_REQUESTS.indexOf(next) + 1} din {SOURCE_REQUESTS.length} · {next.set}</div>
                <h2 style={{ fontSize: 28, letterSpacing: '-0.03em', marginBottom: 10 }}>{next.ask}</h2>
                <p className="muted">Fundal simplu, lumină naturală, fără ochelari sau șapcă, fără filtre.</p>
              </div>
              <button type="button" className="btn btn-primary" disabled={busy || blocked} onClick={() => pick(next.label)}>{busy ? 'Se urcă…' : 'Fă poza sau urc-o'}</button>
            </section>
          ) : (
            <div className="alert alert-ok">Setul de poze e complet. Generează planșele din tab-ul Planșe.</div>
          )}
          <div className="clip-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 12 }}>
            {SOURCE_REQUESTS.map((r) => {
              const p = photos.get(r.label)
              const src = mediaUrl(p?.url ?? null)
              return (
                <button key={r.label} type="button" onClick={() => pick(r.label)} disabled={busy || blocked}
                  style={{ border: 0, cursor: 'pointer', background: 'transparent', padding: 0, textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ aspectRatio: '3 / 4', borderRadius: 18, background: src ? `center / cover no-repeat url("${src}")` : 'rgba(7,11,30,0.06)' }} />
                  <span style={{ fontSize: 12, color: 'var(--text-2)' }}>{r.ask.replace(/\.$/, '')}</span>
                  <span className={`pill pill-${p ? 'green' : r.label === next?.label ? 'blue' : 'gray'}`} style={{ alignSelf: 'flex-start' }}>{p ? 'Urcată' : r.label === next?.label ? 'Urmează' : 'Lipsește'}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {tab === 'planse' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <section className="card tight" style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ flex: '1 1 300px' }}>
              <h2>Pachetul de planșe</h2>
              <p className="muted small" style={{ marginTop: 4 }}>
                {running ? `Se generează ${running} planșe pe motorul nostru…` : photos.size < 3 ? 'Urcă cel puțin 3 poze (corp din față, fața din față, trei sferturi) ca să pornești.' : 'Generat pe GPU-ul nostru din pozele tale; aprobi fiecare planșă.'}
                {failedSheets > 0 && !running ? ` ${failedSheets} au eșuat.` : ''}
              </p>
            </div>
            <button type="button" className="btn btn-primary" disabled={busy || running > 0 || photos.size < 3 || blocked} onClick={generate}>
              {sheets.length ? 'Generează din nou' : 'Generează planșele'}
            </button>
          </section>
          {sheets.length > 0 && (
            <div className="clip-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))' }}>
              {sheets.map((s) => (
                <div key={s.id} className="card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <img src={mediaUrl(s.url) ?? ''} alt={SHEET_LABEL[s.kind] ?? s.kind} style={{ width: '100%', aspectRatio: '3 / 2', objectFit: 'cover', borderRadius: 18, background: '#ECEDF2' }} />
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 4px' }}>
                    <span style={{ fontSize: 15, fontWeight: 600, flexGrow: 1 }}>{SHEET_LABEL[s.kind] ?? s.kind}</span>
                    <span className={`pill pill-${s.status === 'approved' ? 'green' : s.status === 'rejected' ? 'red' : 'blue'}`}>{s.status === 'approved' ? 'Aprobată' : s.status === 'rejected' ? 'Respinsă' : 'De aprobat'}</span>
                  </div>
                  {s.status === 'pending' && (
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button type="button" className="btn btn-primary btn-sm" style={{ flex: 2 }} onClick={() => review(s, 'approved')}>Aprobă</button>
                      <button type="button" className="btn btn-secondary btn-sm" style={{ flex: 1 }} onClick={() => review(s, 'rejected')}>Refă</button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'voce' && (
        <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <h2>Vocea</h2>
            <p className="muted small" style={{ marginTop: 4 }}>Urcă 1–3 minute de vorbit curat, fără muzică: calm, entuziasmat, șoptit, strigat. Din ele se taie mostra de 10–20 s și se face clona.</p>
          </div>
          <div>
            <button type="button" className="btn btn-primary" disabled={busy || blocked} onClick={() => voiceRef.current?.click()}>{busy ? 'Se urcă…' : 'Urcă o înregistrare'}</button>
          </div>
          {voices.map((v) => (
            <div key={v.id} className="row-line">
              <span style={{ flexGrow: 1, fontSize: 14 }}>{v.label}</span>
              <audio src={mediaUrl(v.url) ?? undefined} controls preload="none" style={{ height: 36 }} />
            </div>
          ))}
          <div className="row-line"><span style={{ flexGrow: 1 }}>Mostra de referință</span>{sample ? <audio src={mediaUrl(sample.url) ?? undefined} controls preload="none" style={{ height: 36 }} /> : <span className="pill pill-gray">Urmează</span>}</div>
          <div className="row-line"><span style={{ flexGrow: 1 }}>Clona vocii</span><span className={`pill pill-${avatar.voice_id ? 'green' : 'gray'}`}>{avatar.voice_id ? 'Gata' : 'Urmează'}</span></div>
        </section>
      )}

      {tab === 'acord' && (
        <section className="card tight">
          <h2 style={{ marginBottom: 6 }}>Acordul</h2>
          {avatar.kind === 'fictional' ? (
            <p className="muted">Personaj inventat: nu e nevoie de acord.</p>
          ) : avatar.consent ? (
            <>
              <div className="row-line"><span className="muted" style={{ flexGrow: 1 }}>Cine</span><b>{avatar.consent.cine}</b></div>
              <div className="row-line"><span className="muted" style={{ flexGrow: 1 }}>Până când</span><b>{avatar.consent.pana_cand}</b></div>
              <div className="row-line"><span className="muted" style={{ flexGrow: 1 }}>Ce e permis</span><b>{(avatar.consent.ce_e_permis ?? []).join(', ')}</b></div>
            </>
          ) : (
            <p className="alert alert-error">Lipsește acordul scris. Avatarul nu se poate folosi în producție.</p>
          )}
        </section>
      )}
    </>
  )
}
