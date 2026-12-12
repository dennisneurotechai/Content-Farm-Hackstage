import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { initialsOf, mediaUrl } from '../lib/data'
import { PRO_KINDS, type AvatarRow, type Asset } from '../lib/avatar'
import { Img } from '../components/Media'
import { useSticky } from '../lib/cache'
import Icon from '../components/Icon'

// Biblioteca de avatare: cardul cu portretul generat (avatars.sheet_url), feedback Dennis punctul 10.
export default function Avatare() {
  const [avatars, setAvatars] = useSticky<AvatarRow[] | null>('avatare', null)
  const [assets, setAssets] = useSticky<Asset[]>('avatare.assets', [])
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
        <div><h1>Avatare</h1></div>
        <div className="title-actions"><Link to="/avatare/nou" className="btn btn-primary">+ Avatar</Link></div>
      </div>
      <label className="search"><Icon name="search" size={18} /><input type="search" aria-label="Caută un avatar" placeholder="Caută un avatar" value={q} onChange={(e) => setQ(e.target.value)} /></label>

      {avatars === null ? (
        <div className="clip-grid">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 220 }} />)}</div>
      ) : shown.length === 0 ? (
        <section className="card empty">
          <span className="bubble"><Icon name="user" size={30} /></span>
          <h2 style={{ fontSize: 20 }}>{avatars.length ? 'Niciun avatar cu numele ăsta' : 'Niciun avatar încă'}</h2>
          <Link to="/avatare/nou" className="btn btn-primary">+ Avatar</Link>
        </section>
      ) : (
        <div className="clip-grid">
          {shown.map((a) => {
            const mine = assets.filter((x) => x.avatar_id === a.id)
            const sheets = new Set(mine.filter((x) => (PRO_KINDS as readonly string[]).includes(x.kind) && x.status !== 'rejected').map((x) => x.kind)).size
            const photos = mine.filter((x) => x.kind === 'source_photo').length
            const pic = mediaUrl(a.sheet_url)
            const blocked = a.kind === 'artist' && !a.consent
            return (
              <Link key={a.id} to={`/avatare/${a.id}`} className="card" style={{ padding: 20, textDecoration: 'none', color: 'inherit', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 12, minWidth: 0 }}>
                {pic ? <Img src={pic} alt={a.name} className="face" width={96} height={96} style={{ width: 96, height: 96 }} />
                  : <span className="initials" style={{ width: 96, height: 96, fontSize: 28 }}>{initialsOf(a.name)}</span>}
                <div style={{ width: '100%', minWidth: 0 }}>
                  <div className="one-line" style={{ fontSize: 17, fontWeight: 600 }}>{a.name}</div>
                  <div className="one-line muted" style={{ fontSize: 13, marginTop: 2 }}>{a.kind === 'artist' ? 'Artist, cu acord' : 'Personaj inventat'}</div>
                </div>
                <div className="avatar-pills">
                  {blocked ? <span className="pill pill-red">Fără acord</span> : <span className={`pill pill-${sheets >= PRO_KINDS.length ? 'green' : 'gray'}`}>{sheets}/{PRO_KINDS.length} planșe</span>}
                  <span className="pill pill-gray">{photos} poze</span>
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </>
  )
}
