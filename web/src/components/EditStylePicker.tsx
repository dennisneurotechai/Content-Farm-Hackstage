// Stilul de editare din Brief nou: patternurile văzute în reel-urile reale (edit_patterns), grupate pe cele patru familii,
// ca bife cu iconiță; deasupra, presetările pe sursă (Selly, Nibiru, Beach, Please!) care bifează ce folosește sursa des
// (cel puțin PRESET_MIN din reel-uri). Citește edit_patterns și edit_profiles; nu scrie nimic (valoarea o salvează formularul).
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { EDIT_FAMILIES, PRESET_MIN, type EditPattern, type EditProfile } from '../lib/data'
import Icon, { type IconName } from './Icon'

// Perechile care nu pot sta împreună într-o presetare
const EXCLUSIVE: [string, string][] = [['fast_cuts', 'slow_cuts'], ['captions_word', 'captions_phrase']]

// value: id-urile bifate; onChange: lista nouă
export default function EditStylePicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [patterns, setPatterns] = useState<EditPattern[] | null>(null)
  const [profiles, setProfiles] = useState<EditProfile[]>([])

  // Catalogul și profilurile, o singură dată
  useEffect(() => {
    if (!supabase) return
    Promise.all([
      supabase.from('edit_patterns').select('*').order('sort'),
      supabase.from('edit_profiles').select('source, label, handle, reels, profile').order('source'),
    ]).then(([p, r]) => { setPatterns((p.data as EditPattern[]) ?? []); setProfiles((r.data as EditProfile[]) ?? []) })
  }, [])

  const on = new Set(value)
  const toggle = (id: string) => onChange(on.has(id) ? value.filter((x) => x !== id) : [...value, id])
  // Patternurile pe care sursa le folosește des (din profilul ei măsurat)
  // Patternurile care se exclud (un ritm e ori rapid, ori lent): rămâne doar cel mai frecvent la sursă
  const presetOf = (p: EditProfile) => {
    const f = p.profile.patterns ?? {}
    const ids = Object.entries(f).filter(([, v]) => v >= PRESET_MIN).map(([id]) => id)
    const drop = EXCLUSIVE.flatMap(([a, b]) => (ids.includes(a) && ids.includes(b) ? [(f[a] ?? 0) >= (f[b] ?? 0) ? b : a] : []))
    return ids.filter((id) => !drop.includes(id))
  }
  const isPreset = (p: EditProfile) => { const ids = presetOf(p); return ids.length > 0 && ids.length === value.length && ids.every((x) => on.has(x)) }
  // Pe ce surse se sprijină un pattern, pentru textul de ajutor
  const where = (pt: EditPattern) => profiles.filter((p) => (pt.sources[p.source] ?? 0) > 0).map((p) => `${p.label} ${Math.round((pt.sources[p.source] ?? 0) * 100)}%`).join(' · ')

  if (patterns === null) return <div className="skeleton bf-es-skel" />
  if (patterns.length === 0) return <p className="muted small">Stilurile apar după prima analiză a reel-urilor; până atunci regizorul alege singur.</p>

  return (
    <div className="bf-es">
      {/* Presetările pe sursă: bifează stilul măsurat al artistului sau brandului */}
      <div className="bf-es-presets" role="group" aria-label="Stilul unei surse">
        <span className="bf-es-k">Ca la</span>
        {profiles.map((p) => (
          <button key={p.source} type="button" className={`cat-chip${isPreset(p) ? ' on' : ''}`} aria-pressed={isPreset(p)}
            title={`Din ${p.reels} reel-uri @${p.handle}`} onClick={() => onChange(presetOf(p))}>
            <Icon name="sparkle" size={15} />{p.label}
          </button>
        ))}
        {value.length > 0 && <button type="button" className="cat-chip" onClick={() => onChange([])}><Icon name="close" size={15} />Golește</button>}
      </div>
      {/* Bifele, pe familii */}
      {EDIT_FAMILIES.map(([fam, title]) => {
        const items = patterns.filter((p) => p.family === fam)
        if (!items.length) return null
        return (
          <div key={fam} className="bf-es-fam">
            <div className="bf-es-k">{title}</div>
            <div className="bf-es-chips">
              {items.map((p) => (
                <button key={p.id} type="button" className={`cat-chip${on.has(p.id) ? ' on' : ''}`} aria-pressed={on.has(p.id)}
                  title={`${p.description}${where(p) ? ` · ${where(p)}` : ''}`} onClick={() => toggle(p.id)}>
                  {on.has(p.id) ? <Icon name="check" size={15} /> : <Icon name={p.icon as IconName} size={15} />}{p.label}
                </button>
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}
