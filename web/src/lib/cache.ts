import { useState, type Dispatch, type SetStateAction } from 'react'

// Cache în memorie între pagini (docs/feedback-ui-1722.md, 6): revenirea pe o pagină arată imediat ultimele date,
// iar încărcarea proaspătă le înlocuiește în fundal. Trăiește cât tab-ul; nu scrie nimic pe disc.
const store = new Map<string, unknown>()

export function useSticky<T>(key: string, init: T): [T, Dispatch<SetStateAction<T>>] {
  const [v, set] = useState<T>(() => (store.has(key) ? (store.get(key) as T) : init))
  const setAndKeep: Dispatch<SetStateAction<T>> = (next) => {
    set((prev) => {
      const val = typeof next === 'function' ? (next as (p: T) => T)(prev) : next
      store.set(key, val)
      return val
    })
  }
  return [v, setAndKeep]
}

// Din storyboard citim doar câmpurile afișate în liste, nu tot JSON-ul (cu prompturi și cadre).
export const STORY_COLS = 'title:storyboard->>title, kind:storyboard->>kind, preset:storyboard->>preset, source_footage:storyboard->source_footage, source:storyboard->source, hook:storyboard->shots->0->>on_screen_text'
type Flat = { title?: string; kind?: string; preset?: string; source_footage?: boolean; source?: Record<string, unknown>; hook?: string }
export function storyOf(f: Flat | null | undefined) {
  if (!f) return null
  return { title: f.title, kind: f.kind, preset: f.preset, source_footage: f.source_footage, source: f.source as never, shots: f.hook ? [{ on_screen_text: f.hook }] : undefined }
}
