import { supabase } from './supabase'

// Avatarul (docs/09-avatar.md): pozele cerute pe rând, pachetul de planșe, vocea, acordul.
export type AvatarRow = {
  id: string
  name: string
  kind: 'fictional' | 'artist'
  description: string | null
  personality: string | null
  voice_id: string | null
  sheet_url: string | null
  consent: { cine?: string; pana_cand?: string; ce_e_permis?: string[] } | null
  created_at: string
}
export type Asset = { id: string; avatar_id: string; kind: string; label: string | null; url: string; status: 'pending' | 'approved' | 'rejected'; created_at: string; qc?: unknown }

// Cererile de poză, în ordinea ghidului; eticheta e `label` în avatar_assets.
export const SOURCE_REQUESTS: { label: string; ask: string; set: string }[] = [
  { label: 'body_front', ask: 'Corp întreg, din față, brațele pe lângă corp.', set: 'Corp întreg' },
  { label: 'body_back', ask: 'Corp întreg, din spate.', set: 'Corp întreg' },
  { label: 'body_left', ask: 'Corp întreg, profil stânga.', set: 'Corp întreg' },
  { label: 'body_right', ask: 'Corp întreg, profil dreapta.', set: 'Corp întreg' },
  { label: 'face_front', ask: 'Close-up la față, privește drept în cameră.', set: 'Fața' },
  { label: 'face_left', ask: 'Fața, profil stânga.', set: 'Fața' },
  { label: 'face_right', ask: 'Fața, profil dreapta.', set: 'Fața' },
  { label: 'face_34_left', ask: 'Fața, trei sferturi stânga.', set: 'Fața' },
  { label: 'face_34_right', ask: 'Fața, trei sferturi dreapta.', set: 'Fața' },
  { label: 'face_serious', ask: 'Expresie serioasă.', set: 'Expresii' },
  { label: 'face_laughing', ask: 'Fă-l să râdă.', set: 'Expresii' },
  { label: 'face_talking', ask: 'Vorbind, cu gura deschisă.', set: 'Expresii' },
  { label: 'hand_right_palm', ask: 'Mâna dreaptă, palma.', set: 'Detalii' },
  { label: 'hand_right_back', ask: 'Mâna dreaptă, dosul palmei.', set: 'Detalii' },
]

export const SHEET_KINDS = ['sheet_general', 'sheet_face', 'sheet_expressions', 'sheet_hands', 'sheet_detail', 'outfit'] as const

export const SHEET_LABEL: Record<string, string> = {
  sheet_general: 'Planșa generală', sheet_face: 'Fața', sheet_expressions: 'Expresiile', sheet_hands: 'Mâinile', sheet_detail: 'Detaliile', outfit: 'Ținuta',
}

// Textul tehnic pentru motor (Qwen-Image-Edit, job avatar.sheet). Omul nu îl vede și nu îl scrie (pasul 0 al creierului).
const SHEET_PROMPT: Record<string, string> = {
  sheet_general: 'Character reference sheet of the exact same person from the reference photos: full body front, back, left profile, right profile and three-quarter views side by side, neutral light grey studio background, even soft light, same face, same body, same clothes, photorealistic, not a render.',
  sheet_face: 'Face reference sheet of the exact same person from the reference photos: close-up head shots front, left and right profile, three-quarter left and right, from slightly above and below, neutral grey background, same identity, photorealistic.',
  sheet_expressions: 'Expression reference sheet of the exact same person: neutral serious, smiling, laughing, talking with mouth open, intense stare, head and shoulders, neutral grey background, same identity, photorealistic.',
  sheet_hands: 'Hands reference sheet of the exact same person: both hands, palm and back, relaxed and gesturing, same skin, rings and tattoos as in the reference photos, neutral grey background, photorealistic.',
  sheet_detail: 'Detail reference sheet of the exact same person: close-ups of every tattoo, scar, distinctive mark, hair from behind and accessories visible in the reference photos, neutral grey background, photorealistic.',
  outfit: 'Outfit reference sheet of the exact same person in the clothes from the reference photos: full body front, back and side, neutral grey background, same identity, photorealistic.',
}

export async function uploadAsset(avatarId: string, kind: string, label: string, file: File) {
  if (!supabase) throw new Error('Supabase neconfigurat')
  const ext = (file.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '')
  const folder = kind.startsWith('voice') ? 'voice' : 'source'
  const path = `avatars/${avatarId}/${folder}/${label}-${Date.now()}.${ext}`
  const up = await supabase.storage.from('media').upload(path, file, { contentType: file.type || undefined, upsert: false })
  if (up.error) throw up.error
  const ins = await supabase.from('avatar_assets').insert({ avatar_id: avatarId, kind, label, url: path })
  if (ins.error) throw ins.error
}

// Pune câte un job avatar.sheet pe motor pentru fiecare planșă, cu pozele bune ca referințe.
export async function requestSheets(avatarId: string, refs: string[], kinds: readonly string[] = SHEET_KINDS) {
  if (!supabase) throw new Error('Supabase neconfigurat')
  const rows = kinds.map((kind) => ({
    type: 'avatar.sheet',
    provider: 'engine',
    avatar_id: avatarId,
    input: { avatar_id: avatarId, kind, label: SHEET_LABEL[kind], refs: refs.slice(0, 5), prompt: SHEET_PROMPT[kind], width: 1536, height: 1024, out_path: `avatars/${avatarId}/sheets/${kind}-${Date.now()}.png` },
  }))
  const { error } = await supabase.from('jobs').insert(rows)
  if (error) throw error
}
