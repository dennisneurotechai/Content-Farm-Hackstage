import { useId } from 'react'

// Marca Content Farm, „F-ul în mișcare” (docs/design/logo/logo-mark.svg).
export default function Logo({ size = 28, label }: { size?: number; label?: string }) {
  const id = useId()
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.45" stopColor="#070B1E" />
          <stop offset="1" stopColor="#2E44CE" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill={`url(#${id})`} />
      <path d="M19 13H46V22.5H30.5V28H42V37H30.5V42L19 52Z" fill="#FFFFFF" />
    </svg>
  )
}
