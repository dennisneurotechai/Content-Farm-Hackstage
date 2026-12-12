import { supabase } from './supabase'

// Formele rândurilor, doar câmpurile din supabase/migrations/ pe care le citește interfața.
export type Presence = 'all' | 'occasional' | 'once'
export type CastItem = { avatar_id: string; role: string; role_reference: string; presence: Presence }

export type Avatar = { id: string; name: string; kind: 'fictional' | 'artist'; consent: unknown | null }

export type Brief = {
  id: string
  subject: string
  goal: 'song' | 'tickets'
  ticket_url: string | null
  language: string
  cast: CastItem[]
  theme: string | null
  status: string
  created_at: string
  updated_at: string
}

export type Script = { id: string; brief_id: string | null; status: string; storyboard: { title?: string } | null; created_at: string }

export type Clip = {
  id: string
  script_id: string
  variant: string
  video_url: string | null
  status: 'draft' | 'approved' | 'rejected'
  ai_label: boolean
  created_at: string
  scripts?: { storyboard: { title?: string } | null } | null
}

export type Job = {
  id: string
  type: string
  input: Record<string, unknown>
  status: 'queued' | 'running' | 'done' | 'failed'
  provider: string | null
  model: string | null
  cost_usd: number | null
  cost_credits: number | null
  script_id: string | null
  clip_id: string | null
  attempts: number
  max_attempts: number
  created_at: string
  started_at: string | null
  finished_at: string | null
  error: string | null
}

// Căile din bucket-ul public `media` devin URL-uri; un URL întreg rămâne cum e.
export function mediaUrl(path: string | null): string | null {
  if (!path) return null
  if (/^https?:\/\//.test(path)) return path
  if (!supabase) return null
  return supabase.storage.from('media').getPublicUrl(path.replace(/^media\//, '')).data.publicUrl
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  const pick = parts.length > 1 ? parts[0][0] + (/\d/.test(parts[1]) ? parts[1] : parts[1][0]) : name.slice(0, 2)
  return pick.slice(0, 2).toUpperCase()
}

export function money(usd: number | null | undefined): string {
  if (usd == null) return '–'
  return usd.toFixed(2).replace('.', ',') + ' $'
}

export function when(iso: string): string {
  const d = new Date(iso)
  const today = new Date()
  const hm = d.toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' })
  return d.toDateString() === today.toDateString() ? `azi, ${hm}` : `${d.toLocaleDateString('ro-RO', { day: 'numeric', month: 'short' })}, ${hm}`
}

export function duration(a: string | null, b: string | null): string {
  if (!a) return '–'
  const s = Math.max(0, Math.round(((b ? new Date(b) : new Date()).getTime() - new Date(a).getTime()) / 1000))
  return s < 60 ? `${s} s` : `${Math.round(s / 60)} min`
}

export type Tone = 'blue' | 'green' | 'gray' | 'red' | 'amber'

export const JOB_STATUS: Record<Job['status'], [string, Tone]> = {
  queued: ['În coadă', 'gray'],
  running: ['Rulează', 'blue'],
  done: ['Gata', 'green'],
  failed: ['Eșuat', 'red'],
}

const JOB_TYPE: Record<string, string> = {
  'script.write': 'Scenariul',
  keyframe: 'Cadru-cheie',
  'image.t2i': 'Imagine',
  'image.edit': 'Imagine, editare',
  'avatar.sheet': 'Planșa avatarului',
  'video.generate': 'Video',
  'montage.render': 'Montaj',
  'montage.export_xml': 'Export Premiere',
  'publish.post': 'Publicare',
  'metrics.collect': 'Cifre',
  noop: 'Test',
}

export function jobLabel(j: Job): string {
  const base = JOB_TYPE[j.type] ?? j.type
  const shot = (j.input?.shot_index ?? j.input?.shot) as number | undefined
  const platform = j.input?.platform as string | undefined
  if (shot != null) return `${base}, cadrul ${shot}`
  if (platform) return `${base}, ${platform === 'instagram' ? 'Instagram' : platform === 'tiktok' ? 'TikTok' : platform}`
  return base
}

export const CLIP_STATUS: Record<Clip['status'], [string, Tone]> = {
  draft: ['De aprobat', 'blue'],
  approved: ['Aprobat', 'green'],
  rejected: ['Respins', 'gray'],
}

// Statusul unui brief, din brief (new → scripting → scripted / failed) și din scriptul lui (docs/DECISIONS.md, 12:55).
export function briefStage(b: Brief, s: Script | undefined, hasClip: boolean): [string, Tone, string] {
  if (b.status === 'failed') return ['Eșuat', 'red', 'Scenariul nu s-a scris']
  if (hasClip) return ['Clip montat', 'green', 'Gata de aprobat în Clipuri']
  if (s) {
    const map: Record<string, [string, Tone, string]> = {
      draft: ['Storyboard de aprobat', 'blue', 'Scris, așteaptă aprobarea'],
      approved: ['Aprobat', 'blue', 'Pornește producția'],
      keyframes: ['În producție', 'blue', 'Cadre-cheie'],
      videos: ['În producție', 'blue', 'Video cu voce'],
      montage: ['În producție', 'blue', 'Montaj'],
      failed: ['Eșuat', 'red', 'Producția s-a oprit'],
    }
    return map[s.status] ?? ['În lucru', 'blue', s.status]
  }
  if (b.status === 'scripting') return ['Se scrie', 'blue', 'Claude scrie storyboard-ul']
  return ['Nou', 'gray', 'În coadă']
}
