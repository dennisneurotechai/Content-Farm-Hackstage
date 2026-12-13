// Galeria pe tot ecranul (lightbox cu navigare): imaginea sau clipul mare, săgeți stânga/dreapta, contorul „2 din 6”,
// legenda și butonul de închidere. Merge și cu tastele ← → Esc și cu glisare pe telefon. Folosită prin useGallery() de
// Storyboard (cadre-cheie, video pe cadru), AvatarFisa (planșe, poze), BriefDetalii (referințe, recuzită) și Recuzita.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import Icon from './Icon'

/** Un element din galerie: imagine sau clip (video: true), cu legenda lui. */
export type GalleryItem = { src: string; alt: string; video?: boolean }

// Glisarea minimă, în pixeli, ca să conteze drept „următoarea / precedenta”
const SWIPE_PX = 48

/** Poziția următoare în galerie, circular: după ultima vine prima și invers. */
export const stepIndex = (i: number, n: number, d: number): number => (n <= 0 ? 0 : (((i + d) % n) + n) % n)

// Fereastra galeriei: elementul curent, săgețile (doar dacă sunt mai multe), bara de sus.
function Gallery({ items, index, onIndex, onClose }: { items: GalleryItem[]; index: number; onIndex: (i: number) => void; onClose: () => void }) {
  const many = items.length > 1
  const go = useCallback((d: number) => onIndex(stepIndex(index, items.length, d)), [index, items.length, onIndex])
  const touchX = useRef<number | null>(null)

  // Tastele: săgețile navighează, Escape închide
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      else if (e.key === 'ArrowRight') go(1)
      else if (e.key === 'ArrowLeft') go(-1)
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [go, onClose])

  // Imaginile vecine se încarcă din timp, ca săgeata să nu aștepte rețeaua
  useEffect(() => {
    for (const d of [1, -1]) {
      const it = items[stepIndex(index, items.length, d)]
      if (it && !it.video) new Image().src = it.src
    }
  }, [index, items])

  const it = items[index]
  if (!it) return null
  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation()
  // Pe body, nu în pagină: containerul paginii are animație (transform), care ar ține fereastra „fixă” închisă în el
  return createPortal(
    <div className="lightbox gal" role="dialog" aria-modal="true" aria-label={it.alt} onClick={onClose}
      onTouchStart={(e) => { touchX.current = e.touches[0].clientX }}
      onTouchEnd={(e) => {
        const dx = e.changedTouches[0].clientX - (touchX.current ?? e.changedTouches[0].clientX)
        touchX.current = null
        if (many && Math.abs(dx) >= SWIPE_PX) { e.preventDefault(); go(dx < 0 ? 1 : -1) }
      }}>
      <div className="gal-bar" onClick={stop}>
        <span className="gal-cap one-line">{it.alt}</span>
        {many && <span className="gal-count">{index + 1} din {items.length}</span>}
        <button type="button" className="gal-btn" onClick={onClose} aria-label="Închide"><Icon name="close" size={20} /></button>
      </div>
      {many && <button type="button" className="gal-btn gal-nav gal-prev" onClick={(e) => { stop(e); go(-1) }} aria-label="Precedenta"><Icon name="back" size={22} /></button>}
      {it.video
        ? <video key={it.src} className="gal-media" src={it.src} controls autoPlay playsInline onClick={stop} />
        : <img key={it.src} className="gal-media" src={it.src} alt={it.alt} onClick={stop} />}
      {many && <button type="button" className="gal-btn gal-nav gal-next" onClick={(e) => { stop(e); go(1) }} aria-label="Următoarea"><Icon name="back" size={22} /></button>}
    </div>,
    document.body,
  )
}

/** Cârligul paginilor: open(lista, poziția) deschide galeria; `node` se pune o dată, la finalul paginii. */
export function useGallery(): { open: (items: GalleryItem[], index: number) => void; node: ReactNode } {
  const [g, setG] = useState<{ items: GalleryItem[]; i: number } | null>(null)
  const open = useCallback((items: GalleryItem[], index: number) => { if (items.length) setG({ items, i: Math.max(0, index) }) }, [])
  const node = g ? <Gallery items={g.items} index={g.i} onIndex={(i) => setG({ items: g.items, i })} onClose={() => setG(null)} /> : null
  return { open, node }
}
