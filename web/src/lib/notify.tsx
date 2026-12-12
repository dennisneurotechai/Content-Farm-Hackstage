import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { supabase } from './supabase'
import { platformLabel, variantName, type Job, type Tone } from './data'
import { describeJob, ensureTitles } from './jobTitles'

// Notificările nu au tabel propriu: se deduc din ce se schimbă în scripts, clips, jobs și posts (toate în Realtime).
export type Note = { id: string; tone: Tone; title: string; text: string; at: string; to: string }
type Toast = Note & { key: number }

type Ctx = { notes: Note[]; unread: number; markRead: () => void; toasts: Toast[]; dismiss: (key: number) => void }
const NotifyContext = createContext<Ctx>({ notes: [], unread: 0, markRead: () => {}, toasts: [], dismiss: () => {} })

const SEEN = 'cf-notificari-citite'
export const TOASTS = 'cf-mesaje-scurte'

async function collect(): Promise<Note[]> {
  if (!supabase) return []
  const since = new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString()
  const [s, c, j, p] = await Promise.all([
    supabase.from('scripts').select('id, brief_id, status, title:storyboard->>title, updated_at').gte('updated_at', since).order('updated_at', { ascending: false }).limit(20),
    supabase.from('clips').select('id, variant, status, video_url, updated_at, scripts(title:storyboard->>title, kind:storyboard->>kind)').gte('updated_at', since).order('updated_at', { ascending: false }).limit(20),
    supabase.from('jobs').select('*').eq('status', 'failed').gte('created_at', since).order('created_at', { ascending: false }).limit(10),
    supabase.from('posts').select('id, clip_id, platform, status, error, posted_at, created_at').gte('created_at', since).order('created_at', { ascending: false }).limit(10),
  ])
  const notes: Note[] = []
  for (const x of (s.data as { id: string; brief_id: string; status: string; title: string | null; updated_at: string }[]) ?? []) {
    if (x.status === 'draft') notes.push({ id: 's' + x.id, tone: 'blue', title: x.title ?? 'Storyboard nou', text: 'Storyboard-ul e gata de aprobat', at: x.updated_at, to: `/briefuri/${x.brief_id}` })
  }
  for (const x of (c.data as unknown as { id: string; variant: string; status: string; video_url: string | null; updated_at: string; scripts: { title: string | null; kind: string | null } | null }[]) ?? []) {
    const t = x.scripts?.title ?? 'Clip'
    const v = variantName(x.variant, { kind: x.scripts?.kind ?? undefined })
    if (x.status === 'draft' && x.video_url) notes.push({ id: 'c' + x.id, tone: 'blue', title: t, text: `Montat, ${v} · gata de aprobat`, at: x.updated_at, to: `/clipuri/${x.id}` })
    if (x.status === 'approved') notes.push({ id: 'a' + x.id, tone: 'green', title: t, text: `${v} aprobat · merge la publicare`, at: x.updated_at, to: `/clipuri/${x.id}` })
  }
  const failed = (j.data as Job[]) ?? []
  await ensureTitles(failed)
  for (const x of failed) {
    const d = describeJob(x)
    notes.push({ id: 'j' + x.id, tone: 'red', title: d.title, text: `${d.action} a eșuat${x.error ? `: ${x.error.slice(0, 100)}` : ''}`, at: x.finished_at ?? x.created_at, to: `/joburi/${x.id}` })
  }
  for (const x of (p.data as { id: string; clip_id: string; platform: string; status: string; error: string | null; posted_at: string | null; created_at: string }[]) ?? []) {
    if (x.status === 'published') notes.push({ id: 'p' + x.id, tone: 'green', title: `Publicat pe ${platformLabel(x.platform)}`, text: 'Postarea e online', at: x.posted_at ?? x.created_at, to: `/clipuri/${x.clip_id}` })
    if (x.status === 'failed') notes.push({ id: 'f' + x.id, tone: 'red', title: `Publicarea pe ${platformLabel(x.platform)} a eșuat`, text: x.error ?? '', at: x.created_at, to: `/clipuri/${x.clip_id}` })
  }
  return notes.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 30)
}

export function NotifyProvider({ children }: { children: ReactNode }) {
  const [notes, setNotes] = useState<Note[]>([])
  const [seen, setSeen] = useState<string>(() => localStorage.getItem(SEEN) ?? new Date(0).toISOString())
  const [toasts, setToasts] = useState<Toast[]>([])
  const known = useRef<Set<string> | null>(null)
  const key = useRef(0)

  const refresh = useCallback(async () => {
    const list = await collect()
    setNotes(list)
    // Ce apare nou după prima încărcare devine și mesaj scurt în colț, câteva secunde.
    if (known.current && localStorage.getItem(TOASTS) !== 'off') {
      const fresh = list.filter((n) => !known.current!.has(n.id)).slice(0, 3)
      if (fresh.length) {
        const add = fresh.map((n) => ({ ...n, key: ++key.current }))
        setToasts((t) => [...add, ...t].slice(0, 3))
        for (const a of add) setTimeout(() => setToasts((t) => t.filter((x) => x.key !== a.key)), 6000)
      }
    }
    known.current = new Set(list.map((n) => n.id))
  }, [])

  useEffect(() => {
    const sb = supabase
    if (!sb) return
    refresh()
    const ch = sb.channel('notificari')
    for (const t of ['scripts', 'clips', 'jobs', 'posts']) ch.on('postgres_changes', { event: '*', schema: 'public', table: t }, () => refresh())
    ch.subscribe()
    const t = setInterval(refresh, 30000)
    return () => { clearInterval(t); sb.removeChannel(ch) }
  }, [refresh])

  const markRead = useCallback(() => {
    const now = new Date().toISOString()
    localStorage.setItem(SEEN, now)
    setSeen(now)
  }, [])

  const unread = notes.filter((n) => n.at > seen).length
  const dismiss = (k: number) => setToasts((t) => t.filter((x) => x.key !== k))

  return <NotifyContext.Provider value={{ notes, unread, markRead, toasts, dismiss }}>{children}</NotifyContext.Provider>
}

export function useNotify() {
  return useContext(NotifyContext)
}
