import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'

// Miniatura făcută de pipeline (docs/feedback-ui-1722.md, 6): același drum, cu `_thumb.webp` în loc de extensie.
export function thumbOf(url: string): string {
  const [base, query] = url.split('?')
  const t = base.replace(/\.(png|jpe?g|webp)$/i, '_thumb.webp')
  return query ? `${t}?${query}` : t
}

// Posterul unui clip (13 dec, viteza paginilor): WebP mic făcut de worker lângă MP4, același drum cu `_poster.webp`
// în loc de `.mp4` (worker/src/constants.ts, POSTER). Gol dacă adresa nu e un .mp4.
export const POSTER_SUFFIX = '_poster.webp'
export const POSTER_AT_S = 0.5                                       // cadrul de copertă, același ca POSTER.atS din worker
export function posterOf(url: string): string {
  const m = url.match(/^([^?#]*?)\.mp4([?#].*)?$/i)
  return m ? `${m[1]}${POSTER_SUFFIX}${(m[2] ?? '').replace(/#.*$/, '')}` : ''
}

// Coperta video a unui card: posterul (câțiva KB, apare imediat) peste un <video preload="none"> care se încarcă abia
// când pornește (previzualizare la hover). Fără poster (clip mai vechi decât posterele): cadrul din video, ca înainte.
export function VideoCover({ src, videoRef, className, loop }: { src: string; videoRef?: RefObject<HTMLVideoElement | null>; className?: string; loop?: boolean }) {
  const poster = posterOf(src)
  const [bad, setBad] = useState(!poster)
  return (
    <>
      {/* Sonda: dacă posterul lipsește (404), trecem pe cadrul din video */}
      {poster && !bad && <img src={poster} alt="" hidden onError={() => setBad(true)} />}
      <video ref={videoRef} className={className} src={bad ? `${src}#t=${POSTER_AT_S}` : src} poster={bad ? undefined : poster}
        preload={bad ? 'metadata' : 'none'} muted playsInline loop={loop} disablePictureInPicture aria-hidden="true" tabIndex={-1} />
    </>
  )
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
      {near && <video src={src.includes('#') ? src : `${src}#t=1`} poster={poster ?? (posterOf(src) || undefined)} muted playsInline preload="metadata" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />}
    </div>
  )
}
