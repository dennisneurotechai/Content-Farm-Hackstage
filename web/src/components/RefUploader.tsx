// Materialele de referință din Brief nou (cererea lui Cristian, 13 dec): imagini sau PDF-uri de folosit în clip, de exemplu
// biletul Beach, Please!, un afiș, un logo. Fiecare fișier se urcă imediat în media/briefs/refs/ și primește o notă
// („ce folosim din el”). Scrie: storage media. Valoarea (lista BriefRef) o salvează formularul în briefs.refs.
import { useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { mediaUrl, type BriefRef } from '../lib/data'
import Icon from './Icon'

// Cel mult atâtea fișiere și atâția MB pe fișier; tipurile acceptate
const MAX_FILES = 8
const MAX_MB = 20
const ACCEPT = 'image/*,application/pdf'
// Directorul din bucketul media
const DIR = 'briefs/refs'

export default function RefUploader({ value, onChange }: { value: BriefRef[]; onChange: (v: BriefRef[]) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  // Urcă fișierele alese, unul câte unul; cele prea mari sau peste limită se sar, cu mesaj
  async function add(files: FileList | null) {
    if (!supabase || !files?.length) return
    setBusy(true); setErr(null)
    const out = [...value]
    for (const f of Array.from(files)) {
      if (out.length >= MAX_FILES) { setErr(`Cel mult ${MAX_FILES} fișiere.`); break }
      if (f.size > MAX_MB * 1048576) { setErr(`${f.name} trece de ${MAX_MB} MB.`); continue }
      const path = `${DIR}/${Date.now()}-${f.name.toLowerCase().replace(/[^a-z0-9.]+/g, '-')}`
      const up = await supabase.storage.from('media').upload(path, f, { contentType: f.type || 'application/octet-stream' })
      if (up.error) { setErr(`Nu s-a urcat ${f.name}: ${up.error.message}`); continue }
      out.push({ path, name: f.name, note: '', type: f.type })
    }
    onChange(out); setBusy(false)
    if (input.current) input.current.value = ''
  }
  const update = (i: number, note: string) => onChange(value.map((r, j) => (j === i ? { ...r, note } : r)))

  return (
    <div className="bf-refs">
      {value.map((r, i) => (
        <div key={r.path} className="soft on-soft bf-ref">
          <span className="bf-ref-thumb" aria-hidden="true">
            {r.type.startsWith('image/') ? <img src={mediaUrl(r.path) ?? undefined} alt="" loading="lazy" /> : <Icon name="doc" size={22} />}
          </span>
          <div className="bf-ref-body">
            <div className="bf-ref-top"><span className="one-line">{r.name}</span>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => onChange(value.filter((_, j) => j !== i))}><Icon name="close" size={16} />Scoate</button>
            </div>
            <input className="input" aria-label={`Ce folosim din ${r.name}`} value={r.note} maxLength={200} onChange={(e) => update(i, e.target.value)}
              placeholder="Ce folosim din el: „biletul apare în mână la final, cu data vizibilă”" />
          </div>
        </div>
      ))}
      {err && <div className="alert alert-error" role="status">{err}</div>}
      <input ref={input} type="file" accept={ACCEPT} multiple hidden onChange={(e) => add(e.target.files)} />
      {value.length < MAX_FILES && (
        <button type="button" className="bf-ref-add" disabled={busy} onClick={() => input.current?.click()}>
          <Icon name="upload" size={20} /><span><b>{busy ? 'Se urcă…' : 'Urcă imagini sau PDF'}</b><small>Bilet, afiș, logo, loc. Până la {MAX_FILES} fișiere, {MAX_MB} MB fiecare.</small></span>
        </button>
      )}
    </div>
  )
}
