import { useEffect, useState } from 'react'
import { supabase } from './supabase'

export type ConnState = 'lipsa-config' | 'verific' | 'conectat' | 'eroare'

// Verifică legătura cu Supabase citind numărul de rânduri din `jobs` (fără date).
export function useConnection() {
  const [state, setState] = useState<ConnState>(supabase ? 'verific' : 'lipsa-config')
  const [detail, setDetail] = useState<string>('')

  useEffect(() => {
    if (!supabase) return
    supabase
      .from('jobs')
      .select('id', { count: 'exact', head: true })
      .then(({ error, count }) => {
        if (error) {
          setState('eroare')
          setDetail(error.message)
        } else {
          setState('conectat')
          setDetail(`${count ?? 0} joburi`)
        }
      })
  }, [])

  return { state, detail }
}
