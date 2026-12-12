// Bifa „verificat”, ca la Instagram: rozetă albastră cu colțuri ondulate și bifă albă.
// Apare lângă numele unui artist real cu acord scris (avatars.kind = 'artist' și consent completat).
// Folosită de pages/AvatarFisa.tsx (antetul fișei) și pages/Avatare.tsx (cardurile).
export default function VerifiedBadge({ size = 20 }: { size?: number }) {
  return (
    <svg className="verified-badge" width={size} height={size} viewBox="0 0 40 40" role="img" aria-label="Artist verificat, cu acord scris">
      <title>Artist verificat, cu acord scris</title>
      {/* rozeta: 12 lobi în jurul centrului (forma insignei Instagram) */}
      <path fill="#0095F6" d="M19.998 3.094 14.638 0l-2.972 5.15H5.432v6.354L0 14.64 3.094 20 0 25.359l5.432 3.137v5.905h5.975L14.638 40l5.36-3.094L25.358 40l3.232-5.6h6.162v-6.01L40 25.359 36.905 20 40 14.641l-5.248-3.03v-6.46h-6.419L25.358 0l-5.36 3.094Z" />
      {/* bifa albă */}
      <path fill="#fff" d="M17.204 27.36 10.8 20.954l2.52-2.52 3.884 3.884 9.475-9.474 2.52 2.52-11.995 11.995Z" />
    </svg>
  )
}
