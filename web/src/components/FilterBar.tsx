import { useState } from 'react'
import Icon, { type IconName } from './Icon'

// options: [cheia, eticheta, iconița opțională] pentru fiecare filtru
type Props<T extends string> = { value: T; options: [T, string, IconName?][]; onChange: (v: T) => void }

// Filtrele pe un rând pe desktop; pe mobil, o iconiță de filtru cu meniu (feedback Dennis, punctul 6: zero scroll lateral).
export default function FilterBar<T extends string>({ value, options, onChange }: Props<T>) {
  const [open, setOpen] = useState(false)
  const current = options.find(([k]) => k === value)?.[1] ?? ''
  return (
    <div className="filter-wrap">
      <div className="seg">
        {options.map(([k, l, ic]) => <button key={k} type="button" className={value === k ? 'on' : ''} onClick={() => onChange(k)}>{ic && <Icon name={ic} size={15} />}{l}</button>)}
      </div>
      <div className="filter-mobile">
        <button type="button" className="filter-btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
          <Icon name="filter" size={18} /><span className="one-line" style={{ maxWidth: 220 }}>{current}</span><Icon name="chev" size={16} />
        </button>
        {open && (
          <>
            <div className="menu-back" onClick={() => setOpen(false)} />
            <div className="menu" role="menu" style={{ right: 0, left: 'auto', width: 'min(260px, calc(100vw - 32px))' }}>
              {options.map(([k, l, ic]) => (
                <button key={k} type="button" role="menuitemradio" aria-checked={value === k} className="menu-item"
                  style={value === k ? { fontWeight: 600, background: 'rgba(46,68,206,0.07)' } : undefined}
                  onClick={() => { onChange(k); setOpen(false) }}>{ic && <Icon name={ic} size={16} />}{l}</button>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
