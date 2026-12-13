// Biblioteca de avatare (/avatare): antetul unic, bara de căutare și grila de carduri (portretul, numele, tipul, planșe și poze).
// Citește tabelele avatars și avatar_assets; nu scrie nimic. Crearea e doar în „+ Creează → Avatar nou” (docs/17-interfata.md).
import VerifiedBadge from '../components/VerifiedBadge'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { initialsOf, isVerified, mediaUrl } from '../lib/data'
import { PRO_KINDS, type AvatarRow, type Asset } from '../lib/avatar'
import { Img } from '../components/Media'
import { useSticky } from '../lib/cache'
import Icon from '../components/Icon'
import PageHeader from '../components/PageHeader'
import Toolbar from '../components/Toolbar'
import AvatarTabs from '../components/AvatarTabs'
import '../styles/avatare.css'

// Tipul avatarului, în cuvinte: un artist fără acord scris e marcat ca atare (nu intră în producție).
function kindLabel(a: Pick<AvatarRow, 'kind' | 'consent'>): string {
  if (a.kind === 'fictional') return 'Personaj inventat'
  return a.consent ? 'Artist, cu acord' : 'Artist, fără acord'
}

// Pagina bibliotecii: încarcă o dată avatarele și materialele lor (ținute în cache între navigări).
export default function Avatare() {
  const [avatars, setAvatars] = useSticky<AvatarRow[] | null>('avatare', null)
  const [assets, setAssets] = useSticky<Asset[]>('avatare.assets', [])
  const [q, setQ] = useState('')

  useEffect(() => {
    if (!supabase) return
    // Aceleași două interogări ca înainte: avatarele și materialele lor (doar coloanele de numărat).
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
      <PageHeader title="Avatare" subtitle="Artiștii și personajele din clipuri, cu planșele, pozele și vocea fiecăruia." tabs={<AvatarTabs />} />
      <Toolbar search={q} onSearch={setQ} placeholder="Caută un avatar" />

      {avatars === null ? (
        // Încărcare: schelete cu proporția cardului, fără salt de layout.
        <div className="av-grid" aria-busy="true">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton av-skeleton" />)}</div>
      ) : shown.length === 0 ? (
        // Ecranul gol: butonul spre creare doar când nu există niciun avatar, nu și la o căutare fără rezultat.
        <section className="card empty">
          <span className="bubble"><Icon name="user" size={30} /></span>
          <h2 className="av-empty-title">{avatars.length ? 'Niciun avatar cu numele ăsta' : 'Niciun avatar încă'}</h2>
          <p className="muted">{avatars.length ? 'Încearcă alt nume sau golește căutarea.' : 'Un avatar pornește de la câteva poze și, la artiști, de la acordul scris.'}</p>
          {avatars.length === 0 && <Link to="/avatare/nou" className="btn btn-primary"><Icon name="user-plus" size={16} />Creează primul avatar</Link>}
        </section>
      ) : (
        <div className="av-grid">
          {shown.map((a) => {
            const mine = assets.filter((x) => x.avatar_id === a.id)
            // Planșe: tipurile distincte din pachet, fără cele respinse; poze: pozele sursă urcate.
            const sheets = new Set(mine.filter((x) => (PRO_KINDS as readonly string[]).includes(x.kind) && x.status !== 'rejected').map((x) => x.kind)).size
            const photos = mine.filter((x) => x.kind === 'source_photo').length
            const pic = mediaUrl(a.sheet_url)
            return (
              <Link key={a.id} to={`/avatare/${a.id}`} className="av-card">
                <div className="av-card-pic">
                  {pic ? <Img src={pic} alt="" width={400} height={500} />
                    : <span className="av-card-initials" aria-hidden="true">{initialsOf(a.name)}</span>}
                </div>
                <div className="av-card-body">
                  <span className="av-card-name-row">
                    <span className="av-card-name one-line">{a.name}</span>
                    {/* bifa de verificat: artist real cu acord scris */}
                    {isVerified(a) && <VerifiedBadge size={18} />}
                  </span>
                  <span className="av-card-kind one-line">{kindLabel(a)}</span>
                </div>
                <div className="av-stats">
                  <span className="av-stat"><b>{sheets}/{PRO_KINDS.length}</b>planșe</span>
                  <span className="av-stat"><b>{photos}</b>{photos === 1 ? 'poză' : 'poze'}</span>
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </>
  )
}
