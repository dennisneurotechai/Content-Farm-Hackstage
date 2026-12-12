import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { jobLabel, variantName, type Job } from './data'

// Feedback 17:22, punctul 3: nicăieri tipuri de job. Fiecare rând arată titlul lucrului (clipul, episodul, avatarul)
// și, sub el, acțiunea în română simplă. Titlurile se citesc o dată și rămân în memorie.
const names = new Map<string, string>()
const pending = new Set<string>()

const scriptOf = (j: Job) => (j.script_id ?? (j.input?.script_id as string | undefined)) || null
const avatarOf = (j: Job) => (j.avatar_id ?? (j.input?.avatar_id as string | undefined)) || null

export async function ensureTitles(jobs: Job[]): Promise<boolean> {
  const sb = supabase
  if (!sb) return false
  const sIds = [...new Set(jobs.map(scriptOf).filter((x): x is string => !!x && !names.has('s' + x) && !pending.has('s' + x)))]
  const aIds = [...new Set(jobs.map(avatarOf).filter((x): x is string => !!x && !names.has('a' + x) && !pending.has('a' + x)))]
  const cIds = [...new Set(jobs.map((j) => j.input?.clip_id as string | undefined).filter((x): x is string => !!x && !names.has('c' + x) && !pending.has('c' + x)))]
  if (!sIds.length && !aIds.length && !cIds.length) return false
  ;[...sIds.map((x) => 's' + x), ...aIds.map((x) => 'a' + x), ...cIds.map((x) => 'c' + x)].forEach((k) => pending.add(k))
  const [s, a, c] = await Promise.all([
    sIds.length ? sb.from('scripts').select('id, title:storyboard->>title, kind:storyboard->>kind').in('id', sIds) : null,
    aIds.length ? sb.from('avatars').select('id, name').in('id', aIds) : null,
    cIds.length ? sb.from('clips').select('id, scripts(title:storyboard->>title)').in('id', cIds) : null,
  ])
  for (const r of (s?.data as { id: string; title: string | null; kind: string | null }[]) ?? []) { names.set('s' + r.id, r.title ?? ''); names.set('k' + r.id, r.kind ?? '') }
  for (const r of (a?.data as { id: string; name: string }[]) ?? []) names.set('a' + r.id, r.name)
  for (const r of (c?.data as unknown as { id: string; scripts: { title: string | null } | null }[]) ?? []) names.set('c' + r.id, r.scripts?.title ?? '')
  return true
}

export function useJobTitles(jobs: Job[]): number {
  const [v, setV] = useState(0)
  const key = jobs.map((j) => j.id).join(',')
  useEffect(() => {
    let alive = true
    ensureTitles(jobs).then((changed) => { if (alive && changed) setV((n) => n + 1) })
    return () => { alive = false }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  return v
}

const shotOf = (j: Job) => (j.input?.shot_index ?? j.input?.shot) as number | undefined
const PLATFORM: Record<string, string> = { tiktok: 'TikTok', instagram: 'Instagram' }

// Titlul: ce privește jobul. Acțiunea: ce face, fără nume tehnice.
export function describeJob(j: Job): { title: string; action: string } {
  const sId = scriptOf(j), aId = avatarOf(j)
  const out = (j as Job & { output?: Record<string, unknown> | null }).output ?? null
  const script = sId ? names.get('s' + sId) : undefined
  const clipTitle = j.input?.clip_id ? names.get('c' + (j.input.clip_id as string)) : undefined
  const avatar = aId ? names.get('a' + aId) : undefined
  const shot = shotOf(j)
  const title = j.type === 'trends.scan' ? 'Radarul viral'
    : j.type === 'clip.extract' ? ((j.input?.title as string) || 'Emisiune nouă')
    : j.type === 'metrics.collect' ? 'Cifrele postărilor'
    : j.type.startsWith('avatar.') ? (avatar ?? 'Avatar')
    : script || clipTitle || (j.input?.title as string) || (sId ? 'Clip fără titlu' : 'Sistemul')
  const variant = j.input?.variant ? variantName(String(j.input.variant), { kind: sId ? names.get('k' + sId) : undefined }) : null
  const n = out ? Object.entries(out).find(([k, v]) => typeof v === 'number' && /written|inserted|count|videos|rows|top/.test(k))?.[1] as number | undefined : undefined
  const A: Record<string, string> = {
    'script.write': 'Scenariul și storyboard-ul',
    keyframe: `Cadrul-cheie${shot != null ? ` ${shot}` : ''}`,
    'keyframe.pro': `Cadrul-cheie cu personaj${shot != null ? ` ${shot}` : ''}`,
    'image.t2i': `Imaginea${shot != null ? ` cadrului ${shot}` : ''}`,
    'image.edit': `Imaginea editată${shot != null ? `, cadrul ${shot}` : ''}`,
    'video.generate': `Video pentru cadrul ${shot ?? ''}`.trim(),
    'video.generate.dup': `A doua variantă video, cadrul ${shot ?? ''}`.trim(),
    'sfx.generate': 'Efectele sonore',
    'montage.render': j.status === 'running' || j.status === 'queued' ? `Se montează${variant ? `, ${variant}` : ''}` : `Montajul${variant ? `, ${variant}` : ''}`,
    'montage.export_xml': 'Export pentru Premiere',
    'edit.apply': 'Modificare cerută în cuvinte',
    'publish.post': `Publicare pe ${PLATFORM[j.input?.platform as string] ?? 'rețea'}`,
    'metrics.collect': 'Colectarea cifrelor',
    'trends.scan': n != null ? `Scanare trenduri: ${n} clipuri` : 'Scanare trenduri',
    'clip.extract': 'Clipping: momentele bune din emisiune',
    'avatar.sheet': `Planșa${j.input?.label ? `: ${j.input.label}` : ''}`,
    'avatar.sheet.pro': `Planșa${j.input?.label ? `: ${j.input.label}` : ''}`,
  }
  return { title, action: A[j.type] ?? jobLabel(j) }
}

export const jobSentence = (j: Job) => { const d = describeJob(j); return `${d.action} «${d.title}»` }
