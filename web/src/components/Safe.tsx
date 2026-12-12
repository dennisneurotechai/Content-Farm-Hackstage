import { Component, useEffect, useState, type ReactNode } from 'react'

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
        <button type="button" className="btn btn-secondary" onClick={() => location.reload()}>Reîncarcă</button>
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

// Bara de sus devine liquid glass după primul scroll.
export function useScrolled() {
  const [s, set] = useState(false)
  useEffect(() => {
    const on = () => set(window.scrollY > 8)
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])
  return s
}
