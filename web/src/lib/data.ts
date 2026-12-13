import { supabase } from './supabase'

// Formele rândurilor, doar câmpurile din supabase/migrations/ pe care le citește interfața.
export type Presence = 'all' | 'occasional' | 'once'
export type CastItem = { avatar_id: string; role: string; role_reference: string; presence: Presence }

export type Avatar = { id: string; name: string; kind: 'fictional' | 'artist'; consent: unknown | null; sheet_url?: string | null }   // sheet_url = portretul (fața din distribuție)
/** Bifa „verificat” (VerifiedBadge): artist real cu acord scris. Singurul loc unde se decide. */
export const isVerified = (a: { kind?: string | null; consent?: unknown } | null | undefined) => !!a && a.kind === 'artist' && !!a.consent

// Scopul brief-ului: valorile din briefs.goal_check, cu eticheta afișată (o singură definiție pentru formular și detalii)
export type Goal = 'song' | 'tickets' | 'other'
export const GOALS: [Goal, string][] = [['song', 'Lansare de piesă'], ['tickets', 'Vânzare de bilete'], ['other', 'Altul']]
export const goalLabel = (b: { goal: Goal; goal_note?: string | null }) => b.goal === 'other' ? (b.goal_note?.trim() || 'Alt scop') : (GOALS.find(([g]) => g === b.goal)?.[1] ?? b.goal)
// Limbile clipului (briefs.language), cu steagul desenat în components/Flag.tsx
export const LANGUAGES: [string, string][] = [['ro', 'Română'], ['en', 'Engleză']]
export const languageLabel = (code: string) => LANGUAGES.find(([c]) => c === code)?.[1] ?? code

/** Un moment (un script cu variantele lui) e „de aprobat” doar cât n-are nicio variantă aprobată și are măcar una montată
 *  care așteaptă (13 dec: după ce aprobi o variantă, celelalte nu mai cer decizie). Singura definiție, pentru Clipuri și Clipping. */
export const needsApproval = (clips: { status: string; video_url: string | null }[]) =>
  !clips.some((c) => c.status === 'approved') && clips.some((c) => c.status === 'draft' && !!c.video_url)

/** Un material de referință pe brief: calea în bucketul media, numele fișierului, ce e de folosit din el, tipul MIME. */
export type BriefRef = { path: string; name: string; note: string; type: string }

/** Un pattern de editare văzut în reel-urile reale (tabela edit_patterns, scrisă de worker/stil/stil.py). */
export type EditPattern = { id: string; family: EditFamily; label: string; icon: string; description: string; sources: Record<string, number>; sort: number }
/** Profilul de editare al unei surse (tabela edit_profiles); profile.patterns = cât de des apare fiecare pattern (0..1). */
export type EditProfile = { source: string; label: string; handle: string; reels: number; profile: { patterns?: Record<string, number>; cut_avg_s?: number } }
export type EditFamily = 'ritm' | 'treceri' | 'sunet_text' | 'inceput_final'
/** Familiile, în ordinea din formular, cu titlul lor (cele patru din regula echipei despre stil). */
export const EDIT_FAMILIES: [EditFamily, string][] = [['ritm', 'Ritmul'], ['treceri', 'Trecerile'], ['sunet_text', 'Sunetul și textul'], ['inceput_final', 'Începutul și finalul']]
/** Un pattern intră în presetarea unei surse dacă apare în cel puțin atâtea dintre reel-urile ei. */
export const PRESET_MIN = 0.4

/** Un obiect de recuzită (tabela props, docs/17-reteta-standard.md): poza din media e referința exactă pentru cadre. */
export type Prop = { id: string; name: string; description: string | null; image_url: string; aliases: string[] | null; created_at: string }

export type Brief = {
  id: string
  subject: string
  goal: Goal
  goal_note: string | null        // scopul scris de om când goal = 'other' (migrarea brief_regizor)
  ticket_url: string | null
  language: string
  cast: CastItem[]
  theme: string | null            // doar rândurile vechi; formularul nu mai cere tema (13 dec)
  direction_url: string | null    // JSON-ul regizorului în media (briefs/<id>/regie.json); null = se scrie
  edit_styles: string[]           // stilurile de editare bifate (id-uri din edit_patterns); gol = alege regizorul
  refs: BriefRef[]                // materialele de referință urcate (migrarea referinte_brief)
  props: string[] | null          // obiectele de recuzită alese (id-uri din props); gol = regizorul vede toată biblioteca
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
  status: 'draft' | 'approved' | 'rejected' | 'replaced'
  ai_label: boolean
  created_at: string
  scripts?: { storyboard: StoryMeta | null; brief_id?: string | null } | null
}

// Ce citim din scripts.storyboard ca să grupăm clipurile (clip.extract scrie kind 'clipping' și source.job_id).
export type StoryMeta = {
  title?: string; kind?: string; source_footage?: boolean; preset?: string; caption?: string
  source?: { job_id?: string; start_s?: number; end_s?: number; url?: string | null; file?: string | null }
  shots?: { on_screen_text?: string }[]
}

export const isClipping = (sb: StoryMeta | null | undefined) => sb?.kind === 'clipping' || !!sb?.source_footage

// Variantele de clipping se numesc după preset (docs/14-editing-clipping.md): block = Headline, word = Signature, karaoke = Clean.
const CLIP_PRESET_NAME: Record<string, string> = { A: 'Headline', B: 'Signature', C: 'Clean', headline: 'Headline', signature: 'Signature', clean: 'Clean', split: 'Split' }
// Ce înseamnă stilul de subtitrare al unei variante (timeline.overrides.subtitle_style, montage/src/constants.ts), pe înțelesul omului
export const SUBTITLE_STYLE_LABEL: Record<string, string> = {
  block: 'Subtitrare pe rânduri întregi',
  word: 'Subtitrare un cuvânt odată, mare',
  karaoke: 'Subtitrare karaoke: cuvântul rostit se colorează',
  headline: 'Titlu fix sus, imaginea 16:9 la mijloc',
}
export function variantName(variant: string, sb?: StoryMeta | null): string {
  const key = variant.toLowerCase()
  const m = key.match(/^([a-z]+)-(\d+)$/)
  if (m && CLIP_PRESET_NAME[m[1]]) return `${CLIP_PRESET_NAME[m[1]]} ${m[2]}`
  if (CLIP_PRESET_NAME[key] && key.length > 1) return CLIP_PRESET_NAME[key]
  if (isClipping(sb)) return CLIP_PRESET_NAME[variant] ?? `Varianta ${variant}`
  return `Varianta ${variant}`
}

// Hook-ul de afișat: fără ghilimelele și asteriscurile (cuvântul-cheie) scrise de Claude.
export const cleanHook = (h: string) => h.replace(/\*/g, '').replace(/^[\s„“”"']+|[\s„“”"']+$/g, '')

// Eticheta de pe clip: filmarea reală doar editată nu e „generată” (CC2).
export function aiTag(c: { ai_label: boolean }, sb?: StoryMeta | null): string | null {
  if (isClipping(sb)) return 'Editat cu AI'
  return c.ai_label ? 'Generat cu AI' : null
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
  avatar_id: string | null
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
  'keyframe.pro': 'Cadru-cheie cu personaj',
  'clip.extract': 'Clipping din emisiune',
  'image.t2i': 'Imagine',
  'image.edit': 'Imagine, editare',
  'avatar.sheet': 'Planșa avatarului',
  'avatar.sheet.pro': 'Planșa avatarului',
  'sfx.generate': 'Efecte sonore',
  'edit.apply': 'Modificare prin text',
  'video.generate': 'Video',
  'video.generate.dup': 'Video, a doua variantă',   // dublura unui cadru, pornită de pipeline
  'trends.scan': 'Radarul viral',
  'voice.vo': 'Vocea',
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
  const label = j.input?.label as string | undefined
  if (j.type.startsWith('avatar.sheet') && label) return `${base}, ${label}`
  if (shot != null) return `${base}, cadrul ${shot}`
  if (platform) return `${base}, ${platform === 'instagram' ? 'Instagram' : platform === 'tiktok' ? 'TikTok' : platform}`
  return base
}

export const CLIP_STATUS: Record<Clip['status'], [string, Tone]> = {
  draft: ['De aprobat', 'blue'],
  approved: ['Aprobat', 'green'],
  rejected: ['Respins', 'gray'],
  replaced: ['Înlocuit', 'gray'],
}

// Statusul unui brief, din brief (new → scripting → scripted / failed) și din scriptul lui (docs/DECISIONS.md, 12:55).
export function briefStage(b: Brief, s: Script | undefined, hasClip: boolean): [string, Tone, string] {
  if (b.status === 'failed') return ['Eșuat', 'red', 'Scenariul nu s-a scris']
  if (s?.status === 'hold') return ['Oprit de om', 'amber', 'Oprit înainte de producție']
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

// ───────────── Storyboard, progres, clip, cifre ─────────────
export type Shot = {
  index: number
  kind?: string
  duration_s?: number
  avatar_ids?: string[]
  size?: string
  angle?: string
  camera_move?: string
  action?: string
  dialogue?: { avatar_id: string; line: string }[]
  on_screen_text?: string
  sfx?: string
  cut_in?: { type: string; motive?: string }
  route?: { model: string; chain?: string[]; resolution?: string; duration_s?: number; est_cost_usd?: number; voice_from?: string[] }
}
export type Storyboard = {
  title?: string
  hook?: string
  visual_language?: { palette?: string; film?: string; lenses?: string; light?: string }
  duration_s?: number
  shots?: Shot[]
  music?: { asset?: string; drop_at_shot?: number }
  cta?: { text?: string; url?: string | null }
  caption?: string
  est_cost_usd?: number
  quality?: string
}
export type ScriptFull = { id: string; brief_id: string | null; status: string; storyboard: Storyboard | null; created_at: string; updated_at: string }

export type Progress = {
  script_id: string
  shot_index: number
  keyframe_status: string | null
  keyframe_url: string | null
  video_status: string | null
  video_url: string | null
  video_model: string | null
  video_cost_usd: number | null
  error: string | null
  script_cost_usd: number | null
}

export type Edit = { id: string; clip_id: string; prompt: string; status: string; result_clip_id: string | null; note: string | null; error: string | null; created_at: string }
export type Post = { id: string; clip_id: string; platform: string; url: string | null; posted_at: string | null; status: 'pending' | 'published' | 'failed'; error: string | null; created_at: string }
export type Metric = { post_id: string; views: number | null; likes: number | null; shares: number | null; sound_uses: number | null; clicks: number | null; captured_at: string }

const MODEL: Record<string, string> = {
  'bytedance-seedance-v2-fast': 'Seedance 2 Fast',
  'bytedance-seedance-v2.5': 'Seedance 2.5',
  'veo-3.1-generate-001': 'Veo 3.1',
  'veo-3.1-fast-generate-001': 'Veo 3.1 Fast',
  'gemini-3-pro-image': 'Nano Banana Pro',
  'hf-seedance-2.5': 'Seedance 2.5',          // prin Higgsfield (pipeline/app.py)
  'kling-4': 'Kling 4',
}
export const modelLabel = (m: string | null | undefined) => (m ? MODEL[m] ?? m : '–')

export const CUT: Record<string, string> = {
  hard: 'Tăietură simplă', on_action: 'Pe acțiune', match: 'Pe potrivire', j_cut: 'J-cut', l_cut: 'L-cut',
  smash: 'Bruscă', jump: 'Jump cut', insert: 'Insert', cut: 'Tăietură simplă',
}
export const KIND: Record<string, string> = { ambient: 'Ambient', action: 'Acțiune', dialogue: 'Dialog', documentary: 'Documentar' }

export const SCRIPT_STEPS: [string, string][] = [['draft', 'Draft'], ['approved', 'Aprobat'], ['keyframes', 'Cadre-cheie'], ['videos', 'Video'], ['montage', 'Montaj']]

export const POST_STATUS: Record<Post['status'], [string, Tone]> = {
  pending: ['În așteptare', 'blue'], published: ['Publicat', 'green'], failed: ['Eșuat', 'red'],
}
export const EDIT_STATUS: Record<string, [string, Tone]> = {
  queued: ['În coadă', 'gray'], running: ['Se lucrează', 'blue'], done: ['Gata', 'green'],
  needs_generation: ['Cere generare nouă', 'amber'], failed: ['Eșuat', 'red'],
}
export const platformLabel = (p: string) => (p === 'instagram' ? 'Instagram' : p === 'tiktok' ? 'TikTok' : p)
