import { useEffect, type ReactNode } from 'react'

type Props = { title: string; text?: string; children?: ReactNode; onClose: () => void; actions: ReactNode }

// Fereastră de confirmare (docs/design/ecrane/Popupuri.dc.html): fundalul se estompează, pe mobil urcă de jos.
export default function Modal({ title, text, children, onClose, actions }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div>
          <div className="modal-title">{title}</div>
          {text && <p className="muted" style={{ marginTop: 6, fontSize: 14, lineHeight: 1.45 }}>{text}</p>}
        </div>
        {children}
        <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>{actions}</div>
      </div>
    </div>
  )
}
