import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { initialsOf } from '../lib/data'
import { SOURCE_REQUESTS, SHEET_KINDS, type AvatarRow, type Asset } from '../lib/avatar'
import Icon from '../components/Icon'

// Biblioteca de avatare (docs/design/ecrane/Avatare.dc.html).
export default function Avatare() {
  const [avatars, setAvatars] = useState<AvatarRow[] | null>(null)
  const [assets, setAssets] = useState<Asset[]>([])
  const [q, setQ] = useState('')

  useEffect(() => {
    if (!supabase) return
    Promise.all([
      supabase.from('avatars').select('*').order('created_at'),
      supabase.from('avatar_assets').select('id, avatar_id, kind, label, url, status, created_at'),
    ]).then(([a, s]) => {
      setAvatars((a.data as AvatarRow[]) ?? [])
      setAssets((s.data as Asset[]) ?? [])
    })
  }, [])

  const shown = (avatars ?? []).filter((a) => a.name.toLowerCase().includes(q.trim().toLowerCase()))

  return (
    <>
      <div className="title-row">
        <div>
          <h1>Avatare</h1>
          <p>Personajele din care se fac clipurile. Fiecare are planșe aprobate, voce și, pentru oameni reali, acord scris.</p>
        </div>
        <Link to="/avatare/nou" className="btn btn-primary">+ Avatar</Link>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 16px', background: '#fff', borderRadius: 999, boxShadow: '0 2px 8px rgba(7,11,30,0.06)', maxWidth: 320, marginBottom: 20, color: 'var(--muted)' }}>
        <input type="search" aria-label="Caută" placeholder="Caută un avatar" value={q} onChange={(e) => setQ(e.target.value)}
          style={{ border: 0, background: 'transparent', padding: '12px 0', flexGrow: 1, minWidth: 0, outline: 'none' }} />
      </div>

      {avatars === null ? (
        <div className="clip-grid">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 180 }} />)}</div>
      ) : shown.length === 0 ? (
        <section className="card empty">
          <span className="bubble"><Icon name="user" size={30} /></span>
          <h2 style={{ fontSize: 20 }}>{avatars.length ? 'Niciun avatar cu numele ăsta' : 'Niciun avatar încă'}</h2>
          <p className="muted">Un avatar e un personaj consistent în fiecare cadru: poze, planșe, voce.</p>
          <Link to="/avatare/nou" className="btn btn-primary">+ Avatar</Link>
        </section>
      ) : (
        <div className="clip-grid">
          {shown.map((a) => {
            const mine = assets.filter((x) => x.avatar_id === a.id)
            const photos = new Set(mine.filter((x) => x.kind === 'source_photo' && x.status !== 'rejected').map((x) => x.label)).size
            const sheets = mine.filter((x) => (SHEET_KINDS as readonly string[]).includes(x.kind) && x.status === 'approved').length
            const voice = mine.some((x) => x.kind === 'voice_sample') || !!a.voice_id
            const pct = Math.round(((Math.min(photos, SOURCE_REQUESTS.length) / SOURCE_REQUESTS.length) * 0.6 + (Math.min(sheets, SHEET_KINDS.length) / SHEET_KINDS.length) * 0.4) * 100)
            const blocked = a.kind === 'artist' && !a.consent
            return (
              <Link key={a.id} to={`/avatare/${a.id}`} className="card" style={{ padding: 24, textDecoration: 'none', color: 'inherit', display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <span className="initials" style={{ width: 56, height: 56, fontSize: 18 }}>{initialsOf(a.name)}</span>
                  <div style={{ minWidth: 0 }}>
                    <div className="ellipsis" style={{ fontSize: 17, fontWeight: 600 }}>{a.name}</div>
                    <div style={{ marginTop: 6 }}><span className={`pill pill-${a.kind === 'artist' ? 'gray' : 'blue'}`}>{a.kind === 'artist' ? 'Persoană reală' : 'Personaj inventat'}</span></div>
                  </div>
                </div>
                <div>
                  <div style={{ display: 'flex', fontSize: 13, marginBottom: 6 }}><span className="muted" style={{ flexGrow: 1 }}>Consistență</span><b>{pct}%</b></div>
                  <div style={{ height: 6, borderRadius: 999, background: 'rgba(7,11,30,0.06)' }}><div style={{ height: 6, borderRadius: 999, background: 'var(--royal)', width: `${pct}%` }} /></div>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <span className="pill pill-gray">{sheets} din {SHEET_KINDS.length} planșe</span>
                  {blocked ? <span className="pill pill-red">Blocat fără acord</span> : <span className={`pill pill-${voice ? 'green' : 'amber'}`}>{voice ? 'Vocea gata' : 'Vocea lipsește'}</span>}
                </div>
              </Link>
            )
          })}
        </div>
      )}
      <p className="muted" style={{ fontSize: 12, margin: '20px 8px 0' }}>Fața și vocea reale doar pentru artiști Global Records, cu acordul semnat și materialele organizatorilor.</p>
    </>
  )
}
