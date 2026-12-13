import { Component, useEffect, useState, type ReactNode } from 'react'
import Icon from './Icon'

// Un ecran care cade nu mai lasă pagina albă (bug-ul „Acordul”): arată eroarea și un buton de reîncărcare.
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) { return { error } }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <section className="card empty">
        <h2 style={{ fontSize: 20 }}>Ecranul nu s-a putut afișa</h2>
        <p className="muted small">{this.state.error.message}</p>
        <button type="button" className="btn btn-secondary" onClick={() => location.reload()}><Icon name="retry" size={16} />Reîncarcă</button>
      </section>
    )
  }
}

// Imaginea pe tot ecranul; se închide la clic sau Escape.
export function Lightbox({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
  return <div className="lightbox" role="dialog" aria-label={alt} onClick={onClose}><img src={src} alt={alt} /></div>
}

// Bara de sus devine liquid glass după primul scroll. Pe mobil se derulează `main.page`, nu documentul
// (vezi „Bara de jos fixă pe iPhone” în index.css), deci ascultăm scroll-ul în faza de captură și citim
// derularea paginii; scroll-urile orizontale din interior (variante, benzi) nu contează.
export function useScrolled() {
  const [s, set] = useState(false)
  useEffect(() => {
    const on = (e?: Event) => {
      const t = e?.target
      if (t instanceof Element && !t.matches('main.page')) return
      set((t instanceof Element ? t.scrollTop : window.scrollY) > 8)
    }
    on()
    document.addEventListener('scroll', on, { passive: true, capture: true })
    return () => document.removeEventListener('scroll', on, { capture: true })
  }, [])
  return s
}
