import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { when } from '../lib/data'
import FilterBar from '../components/FilterBar'
import Icon from '../components/Icon'

type Trend = { id: string; name: string; structure: unknown; hook: string | null; sound_cue: string | null; source_url: string | null; created_at: string }
type Kind = 'all' | 'sound' | 'format' | 'hook'

// Câmpurile din `structure` sunt libere: citim tipul, platforma și descrierea dacă există.
function meta(t: Trend) {
  const s = (t.structure && typeof t.structure === 'object' ? t.structure : {}) as Record<string, unknown>
  const text = typeof t.structure === 'string' ? t.structure : (s.description ?? s.what ?? s.format ?? s.text) as string | undefined
  const declared = String(s.type ?? s.kind ?? '').toLowerCase()
  const kind: Exclude<Kind, 'all'> = /sun|sound|audio/.test(declared) ? 'sound' : /hook/.test(declared) ? 'hook' : /format/.test(declared) ? 'format' : t.sound_cue && !t.hook ? 'sound' : t.hook && !text ? 'hook' : 'format'
  const platform = (s.platform as string) || (t.source_url?.includes('tiktok') ? 'TikTok' : t.source_url?.includes('instagram') ? 'Reels' : null)
  return { text, kind, platform }
}
const KIND: Record<Exclude<Kind, 'all'>, [string, string]> = { sound: ['Sunet', 'blue'], format: ['Format', 'green'], hook: ['Hook', 'amber'] }

// Trenduri / Internet Intelligence (docs/design/ecrane/Trenduri.dc.html): ce prinde acum, cu sursa; din tabela `trends`.
export default function Trenduri() {
  const nav = useNavigate()
  const [rows, setRows] = useState<Trend[] | null>(null)
  const [q, setQ] = useState('')
  const [kind, setKind] = useState<Kind>('all')

  useEffect(() => {
    supabase?.from('trends').select('*').order('created_at', { ascending: false }).limit(100).then(({ data }) => setRows((data as Trend[]) ?? []))
  }, [])

  const shown = (rows ?? []).map((t) => ({ t, m: meta(t) }))
    .filter(({ t, m }) => (kind === 'all' || m.kind === kind) && (!q.trim() || [t.name, t.hook, t.sound_cue, m.text].join(' ').toLowerCase().includes(q.trim().toLowerCase())))
  const last = rows?.[0]?.created_at

  function toBrief(t: Trend) {
    const parts = [`Folosește formatul de trend „${t.name}”.`, t.hook ? `Hook: ${t.hook}.` : '', t.sound_cue ? `Sunet: ${t.sound_cue}.` : '']
    nav('/briefuri/nou', { state: { idea: parts.filter(Boolean).join(' ') } })
  }

  return (
    <>
      <div className="title-row">
        <div><h1>Trenduri</h1></div>
        {last && <div className="title-actions hide-mobile"><span className="chip-live" style={{ display: 'flex' }}>Actualizat {when(last)}</span></div>}
      </div>
      <label className="search"><Icon name="search" size={18} /><input type="search" aria-label="Caută un trend" placeholder="Caută un sunet, un format, un hook" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <FilterBar value={kind} onChange={setKind} options={[['all', 'Toate'], ['sound', 'Sunete'], ['format', 'Formate'], ['hook', 'Hook-uri']]} />

      {rows === null ? (
        <div className="clip-grid">{[0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 220 }} />)}</div>
      ) : shown.length === 0 ? (
        <section className="card empty">
          <span className="bubble"><Icon name="bars" size={30} /></span>
          <h2 style={{ fontSize: 20 }}>{rows.length ? 'Niciun trend cu filtrul ăsta' : 'Niciun trend încă'}</h2>
          <p className="muted">Trendurile le adaugă analiza de internet (Dennis, Iulian) în tabela trends, cu sursa fiecăruia.</p>
        </section>
      ) : (
        <div className="clip-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 320px), 1fr))', alignItems: 'start' }}>
          {shown.map(({ t, m }) => (
            <article key={t.id} className="card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <span className={`pill pill-${KIND[m.kind][1]}`}>{KIND[m.kind][0]}</span>
                {m.platform && <span className="pill pill-gray">{m.platform}</span>}
                <span className="spacer" />
                <span className="muted" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>{when(t.created_at)}</span>
              </div>
              <div style={{ fontSize: 18, fontWeight: 600, letterSpacing: '-0.01em' }}>{t.name}</div>
              {m.text && <p style={{ fontSize: 14, color: 'var(--text-2)', lineHeight: 1.45 }}>{m.text}</p>}
              {(t.hook || t.sound_cue) && <div className="soft" style={{ padding: '10px 14px', fontSize: 14 }}>{t.hook ? `„${t.hook}”` : t.sound_cue}</div>}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="one-line muted" style={{ flex: '1 1 0', fontSize: 12 }}>
                  {t.source_url ? <a href={t.source_url} target="_blank" rel="noreferrer" style={{ color: 'inherit' }}>Sursa: {t.source_url.replace(/^https?:\/\/(www\.)?/, '')}</a> : 'Fără sursă'}
                </span>
                <button type="button" className="btn btn-tint btn-sm" onClick={() => toBrief(t)}>Folosește în brief</button>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  )
}
