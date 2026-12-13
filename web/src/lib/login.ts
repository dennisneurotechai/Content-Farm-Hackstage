// Intrarea cu nume de utilizator (Login.tsx): contul public al juriului și regula care face dintr-un nume un email.
// Supabase cere email la autentificare; un nume fără „@” primește domeniul de mai jos. Folosit de Login.tsx și de teste.

// Domeniul conturilor cu nume scurt (nu primește mail: e doar eticheta contului)
export const LOGIN_DOMAIN = 'hackstage.neurotechagency.net'
// Contul juriului, afișat sub formular (decizia lui Cristian, 13 dec): e public intenționat, nu un secret
export const JURY = { user: 'hackstage', password: 'NeuroTech-AI-castigator' } as const

/** Ce trimitem la Supabase: emailul scris, sau numele de utilizator cu domeniul conturilor scurte. */
export function loginEmail(input: string): string {
  const v = input.trim().toLowerCase()
  return v.includes('@') ? v : `${v}@${LOGIN_DOMAIN}`
}
