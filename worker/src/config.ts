import { fileURLToPath } from 'node:url';

// Configurația workerului, citită o singură dată din mediu (worker/.env pe lab).
// Singurul loc cu valorile implicite; restul codului primește obiectul Config.

export interface Config {
  supabaseUrl: string;
  serviceRoleKey: string;                       // cheia service_role: trece peste RLS, stă doar în .env
  workerId: string;                             // scris în jobs.worker_id
  pollMs: number;                               // pauza când coada e goală
  staleMinutes: number;                         // după cât timp un job running e considerat abandonat
  retrySeconds: number;                         // amânarea reîncercării după eșec
  tmpDir: string;                               // fișierele temporare ale joburilor (worker/tmp/, în .gitignore)
  cacheDir: string;                             // analizele cadrelor, păstrate între joburi (worker/.cache/analysis/, în .gitignore)
  blotato?: {                                   // lipsă = workerul nu cere joburile de publicare (așteaptă în coadă)
    apiKey: string;
    accounts: { instagram?: string; tiktok?: string };   // id-urile de cont Blotato (obligatorii pentru platforma folosită)
    tiktokPrivacy?: string;                     // implicit PUBLIC_TO_EVERYONE (publish/src/constants.ts)
  };
  elevenLabsApiKey?: string;                    // lipsă = fără efecte sonore generate (sfx.generate nu se cere, montajul merge fără)
  apifyToken?: string;                          // lipsă = radarul citește doar conturile urmărite (fără hashtag-uri și căutări)
  anthropicApiKey?: string;                     // lipsă = editările prin text merg doar pe reguli (edit-claude.ts nu se apelează)
}

/** Valorile implicite pentru câmpurile opționale. */
export const DEFAULTS = {
  workerId: 'lab-1', pollMs: 2000, staleMinutes: 15, retrySeconds: 30,
  tmpDir: fileURLToPath(new URL('../tmp/', import.meta.url)),   // worker/tmp/
  cacheDir: fileURLToPath(new URL('../.cache/analysis/', import.meta.url)),   // worker/.cache/analysis/
} as const;

/** Citește un număr întreg pozitiv din mediu sau întoarce valoarea implicită. */
function positiveInt(env: NodeJS.ProcessEnv, name: string, fallback: number): number {
  const raw = env[name];
  if (raw === undefined || raw === '') return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) throw new Error(`${name} trebuie să fie un întreg pozitiv, nu „${raw}”`);
  return n;
}

/** Construiește Config din variabilele de mediu; oprește pornirea dacă lipsesc credențialele. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const missing = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'].filter((k) => !env[k]);
  if (missing.length) throw new Error(`Lipsesc din .env: ${missing.join(', ')}`);
  return {
    supabaseUrl: env.SUPABASE_URL!,
    serviceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY!,
    workerId: env.WORKER_ID || DEFAULTS.workerId,
    pollMs: positiveInt(env, 'POLL_MS', DEFAULTS.pollMs),
    staleMinutes: positiveInt(env, 'STALE_MINUTES', DEFAULTS.staleMinutes),
    retrySeconds: positiveInt(env, 'RETRY_SECONDS', DEFAULTS.retrySeconds),
    tmpDir: env.TMP_DIR || DEFAULTS.tmpDir,
    cacheDir: env.CACHE_DIR || DEFAULTS.cacheDir,
    blotato: env.BLOTATO_API_KEY ? {
      apiKey: env.BLOTATO_API_KEY,
      accounts: { instagram: env.BLOTATO_ACCOUNT_INSTAGRAM || undefined, tiktok: env.BLOTATO_ACCOUNT_TIKTOK || undefined },
      tiktokPrivacy: env.BLOTATO_TIKTOK_PRIVACY || undefined,
    } : undefined,
    elevenLabsApiKey: env.ELEVENLABS_API_KEY || undefined,
    apifyToken: env.APIFY_TOKEN || undefined,
    anthropicApiKey: env.ANTHROPIC_API_KEY || undefined,
  };
}
