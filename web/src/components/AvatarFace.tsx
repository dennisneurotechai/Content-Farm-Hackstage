import { Img } from './Media'
import { initialsOf, mediaUrl } from '../lib/data'

// Fața unui avatar într-un cerc: portretul din avatars.sheet_url, iar fără portret inițialele numelui.
// Folosită în distribuția brief-ului (pages/BriefNou.tsx, pages/BriefDetalii.tsx); mărimea vine din clasa primită.
export default function AvatarFace({ name, sheetUrl, className }: { name: string; sheetUrl?: string | null; className: string }) {
  const src = mediaUrl(sheetUrl ?? null)
  // portretul e decorativ: numele e scris lângă el
  return src ? <Img src={src} alt="" className={`face ${className}`} width={88} height={88} />
    : <span className={`initials ${className}`} aria-hidden="true">{initialsOf(name)}</span>
}
