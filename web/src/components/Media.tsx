import { useEffect, useRef, useState, type CSSProperties } from 'react'

// Miniatura făcută de pipeline (docs/feedback-ui-1722.md, 6): același drum, cu `_thumb.webp` în loc de extensie.
export function thumbOf(url: string): string {
  const [base, query] = url.split('?')
  const t = base.replace(/\.(png|jpe?g|webp)$/i, '_thumb.webp')
  return query ? `${t}?${query}` : t
}

type ImgProps = { src: string; alt: string; thumb?: boolean; className?: string; style?: CSSProperties; width?: number; height?: number; onClick?: () => void }

// Imagine leneșă: miniatura WebP în liste (originalul dacă miniatura lipsește), fundal gri până se încarcă, fără salt de layout.
export function Img({ src, alt, thumb = true, className, style, width, height, onClick }: ImgProps) {
  const [cur, setCur] = useState(thumb && !src.endsWith('_thumb.webp') ? thumbOf(src) : src)
  const [ok, setOk] = useState(false)
  return (
    <img
      src={cur}
      alt={alt}
      width={width}
      height={height}
      loading="lazy"
      decoding="async"
      className={`${className ?? ''} img-lazy${ok ? ' loaded' : ''}`}
      style={style}
      onClick={onClick}
      onLoad={() => setOk(true)}
      onError={() => { if (cur !== src) setCur(src) }}
    />
  )
}

// Video din liste: se încarcă abia când ajunge aproape de ecran (fără zeci de MP4-uri pornite odată).
export function LazyVideo({ src, poster, className, style }: { src: string; poster?: string; className?: string; style?: CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || near) return
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setNear(true); io.disconnect() } }, { rootMargin: '200px' })
    io.observe(el)
    return () => io.disconnect()
  }, [near])
  return (
    <div ref={ref} className={className} style={{ position: 'absolute', inset: 0, ...style }}>
      {near && <video src={src.includes('#') ? src : `${src}#t=1`} poster={poster} muted playsInline preload="metadata" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />}
    </div>
  )
}
