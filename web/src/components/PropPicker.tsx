// Alegerea recuzitei în Brief nou (docs/17-reteta-standard.md): obiectele din biblioteca props, ca bife cu poza lor.
// Fără niciun obiect ales, regizorul vede toată biblioteca. Citește props; valoarea (id-urile) o salvează formularul în briefs.props.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { mediaUrl, type Prop } from '../lib/data'
import Icon from './Icon'

export default function PropPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [props, setProps] = useState<Prop[] | null>(null)
  useEffect(() => {
    supabase?.from('props').select('*').order('name').then(({ data }) => setProps((data as Prop[]) ?? []))
  }, [])
  const on = new Set(value)
  const toggle = (id: string) => onChange(on.has(id) ? value.filter((x) => x !== id) : [...value, id])

  if (props === null) return <div className="skeleton bf-es-skel" />
  return (
    <div className="bf-props">
      {props.map((p) => (
        <button key={p.id} type="button" className={`bf-prop${on.has(p.id) ? ' on' : ''}`} aria-pressed={on.has(p.id)} title={p.description ?? p.name} onClick={() => toggle(p.id)}>
          <span className="bf-prop-img"><img src={mediaUrl(p.image_url) ?? undefined} alt="" loading="lazy" />{on.has(p.id) && <span className="bf-prop-check"><Icon name="check" size={14} /></span>}</span>
          <span className="bf-prop-name one-line">{p.name}</span>
        </button>
      ))}
      <Link to="/recuzita" className="bf-prop bf-prop-add"><span className="bf-prop-img"><Icon name="plus" size={22} /></span><span className="bf-prop-name">Obiect nou</span></Link>
      {props.length === 0 && <p className="muted small">Biblioteca e goală; adaugă biletul sau alt obiect în Recuzită.</p>}
    </div>
  )
}
