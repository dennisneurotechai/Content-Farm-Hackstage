// Steagul unei limbi (briefs.language), desenat în SVG (standardul de interfață nu admite emoji). Folosit de BriefNou.
// ro = tricolorul românesc; en = steagul Regatului Unit, simplificat pentru 20 px.
export default function Flag({ code, size = 20 }: { code: string; size?: number }) {
  const h = Math.round(size * 0.7)
  const common = { width: size, height: h, viewBox: '0 0 30 21', 'aria-hidden': true as const, className: 'flag' }
  if (code === 'ro') return (
    <svg {...common}><rect width="10" height="21" fill="#002B7F" /><rect x="10" width="10" height="21" fill="#FCD116" /><rect x="20" width="10" height="21" fill="#CE1126" /></svg>
  )
  if (code === 'en') return (
    <svg {...common}>
      <rect width="30" height="21" fill="#012169" />
      <path d="M0 0L30 21M30 0L0 21" stroke="#fff" strokeWidth="4" />
      <path d="M0 0L30 21M30 0L0 21" stroke="#C8102E" strokeWidth="1.6" />
      <path d="M15 0V21M0 10.5H30" stroke="#fff" strokeWidth="6" />
      <path d="M15 0V21M0 10.5H30" stroke="#C8102E" strokeWidth="3.4" />
    </svg>
  )
  return null
}
