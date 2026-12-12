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
  // Câmpurile reale (Dennis): cine, cum, data, ce_e_permis, pana_cand, regula; tipurile pot varia, interfața le citește tolerant.
  consent: Record<string, unknown> | null
  // Stilul de editing învățat din reel-uri (docs/16, secțiunea 2); null = presetul implicit
  edit_style?: Record<string, unknown> | null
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

export const SHEET_KINDS = ['sheet_detail', 'sheet_face', 'sheet_general', 'sheet_expressions', 'sheet_hands', 'outfit'] as const
// Pachetul de calitate maximă (pipeline/app.py, AVATAR_PACK): portretul, fața, corpul, expresiile.
export const PRO_KINDS = ['sheet_detail', 'sheet_face', 'sheet_general', 'sheet_expressions'] as const

export const SHEET_LABEL: Record<string, string> = {
  sheet_detail: 'Portretul', sheet_general: 'Corpul întreg', sheet_face: 'Fața', sheet_expressions: 'Expresiile', sheet_hands: 'Mâinile', outfit: 'Ținuta',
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

// Același pachet ca pipeline-ul lui Dennis (job `avatar.sheet.pro`, Nano Banana Pro prin ElevenLabs, decizia de la 15:24).
// Textul tehnic e copia celui din pipeline/app.py; omul nu îl vede.
const PRO_PACK: [string, string, string, string, string][] = [
  ['sheet_detail', 'portret de profil', '3:4', '2K', 'Professional profile photo of exactly this person, head and shoulders, facing the camera, relaxed natural expression, eyes sharp.'],
  ['sheet_face', 'planșa feței', '16:9', '4K', 'Head-and-shoulders identity reference sheet of exactly this person, four photos side by side on one plain light grey background, left to right: front, three-quarter left, left profile, right profile. Same lighting in all four.'],
  ['sheet_general', 'planșa generală', '16:9', '4K', 'Full-body identity reference sheet of exactly this person, four photos side by side on one plain light grey background, left to right: front, three-quarter, side profile, back. Whole body visible head to shoes.'],
  ['sheet_expressions', 'planșa expresiilor', '3:2', '4K', 'Expression reference sheet of exactly this person, six head-and-shoulders photos in a 3x2 grid on a plain light grey background: neutral, warm smile, laughing, serious, surprised, talking mid-sentence.'],
]
const PRO_STYLE = ' Identity must match the reference photos exactly: face shape, eyes, eyebrows, nose, lips, ears, hairline and haircut, facial hair, skin tone and marks, and only the accessories visible in the references. Same clothes as in the references. Soft natural window light, true-to-life colors, tack-sharp focus, high detail, natural skin texture with pores, no retouching, no beautification, no blur. Photorealistic photograph shot on a full-frame camera with an 85mm lens. Not a render, not CGI, not an illustration.'

export async function requestProPack(avatar: AvatarRow, refs: string[]) {
  if (!supabase) throw new Error('Supabase neconfigurat')
  const slug = refs[0]?.split('/')[1] ?? avatar.id
  const rows = PRO_PACK.map(([kind, label, ar, res, prompt]) => ({
    type: 'avatar.sheet.pro', provider: 'elevenlabs', model: 'gemini-3-pro-image', avatar_id: avatar.id, max_attempts: 200,
    input: { avatar_id: avatar.id, kind, label, aspect_ratio: ar, resolution: res, refs: refs.slice(0, 10), replace: true,
      prompt: `${prompt} Person: ${avatar.description || avatar.name}.${PRO_STYLE}`, out_path: `avatars/${slug}/sheets/pro_${kind}.jpg` },
  }))
  const { error } = await supabase.from('jobs').insert(rows)
  if (error) throw error
}

// Acordul afișat câmp cu câmp, orice formă ar avea valorile.
export const CONSENT_LABEL: Record<string, string> = {
  cine: 'Cine', cum: 'Cum', data: 'Data', ce_e_permis: 'Ce e permis', pana_cand: 'Până când', regula: 'Regula',
}
export function consentText(v: unknown): string {
  if (v == null || v === '') return '–'
  if (Array.isArray(v)) return v.map(consentText).join(', ')
  if (typeof v === 'object') return Object.entries(v as Record<string, unknown>).map(([k, x]) => `${k}: ${consentText(x)}`).join('; ')
  return String(v)
}
