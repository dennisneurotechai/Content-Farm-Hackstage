// Punctul de intrare al workerului pe lab (pornit de systemd, vezi deploy/).
// Bucla: rulează joburi cât există, doarme POLL_MS când coada e goală,
// readuce joburile abandonate la fiecare STALE_MINUTES, se oprește curat la SIGTERM/SIGINT.
import { loadConfig } from './config.js';
import { supabaseClient, supabaseQueue } from './queue.js';
import { runOnce } from './runner.js';
import { createHandlers } from './handlers/index.js';
import { supabaseMontageStore } from './montage-store.js';
import { supabasePublishStore } from './publish-store.js';
import { supabaseEditStore } from './edit-store.js';
import { claudeInterpreter } from './edit-claude.js';
import { claudeMomentPicker } from './clip-claude.js';
import { supabaseClipStore } from './clip-store.js';
import { supabaseTrendStore } from './trend-store.js';
import { claudeTrendClassifier } from './trend-claude.js';
import { elevenLabsSfx } from './sfx.js';
import { supabaseBriefStore } from './brief-store.js';
import { claudeDirector } from './brief-claude.js';
import { blotatoClient } from '../../publish/src/blotato.ts';

const cfg = loadConfig();
const db = supabaseClient(cfg.supabaseUrl, cfg.serviceRoleKey);
const queue = supabaseQueue(db);
const handlers = createHandlers({
  montage: supabaseMontageStore(db),
  edits: supabaseEditStore(db),                                     // edit.apply (D1b)
  claude: cfg.anthropicApiKey ? claudeInterpreter(cfg.anthropicApiKey) : undefined,
  trends: { store: supabaseTrendStore(db),                          // trends.scan (radarul viral)
    ...(cfg.apifyToken && { apify: { token: cfg.apifyToken } }),
    ...(cfg.anthropicApiKey && { classify: claudeTrendClassifier(cfg.anthropicApiKey) }) },
  clipping: cfg.anthropicApiKey ? { clips: supabaseClipStore(db), pick: claudeMomentPicker(cfg.anthropicApiKey) } : undefined,   // clip.extract (K1) doar cu cheia Anthropic
  direct: cfg.anthropicApiKey ? { store: supabaseBriefStore(db), director: claudeDirector(cfg.anthropicApiKey) } : undefined,   // brief.direct (regizorul)
  tmpDir: cfg.tmpDir,
  render: {                                                         // analizele cadrelor (cache pe disc) și efectele sonore
    cacheDir: cfg.cacheDir,
    sfx: cfg.elevenLabsApiKey ? elevenLabsSfx(cfg.elevenLabsApiKey) : undefined,
  },
  publish: cfg.blotato && {
    store: supabasePublishStore(db, cfg.supabaseUrl),
    blotato: blotatoClient(cfg.blotato.apiKey),
    supabaseUrl: cfg.supabaseUrl,
    accounts: cfg.blotato.accounts,
    tiktokPrivacy: cfg.blotato.tiktokPrivacy,
  },
});
if (!cfg.elevenLabsApiKey) console.log('fără ELEVENLABS_API_KEY: fără efecte sonore noi (sfx.generate așteaptă în coadă)');
if (!cfg.anthropicApiKey) console.log('fără ANTHROPIC_API_KEY: edit.apply merge doar pe reguli');
if (!cfg.blotato) console.log('fără BLOTATO_API_KEY: publish.post și metrics.collect așteaptă în coadă');
let stopping = false;

// Oprire curată: termină jobul curent, apoi iese (systemd trimite SIGTERM)
for (const sig of ['SIGTERM', 'SIGINT'] as const) process.on(sig, () => { stopping = true; });

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Readuce în coadă joburile blocate în running de un worker oprit brusc. */
async function requeue(): Promise<void> {
  try {
    const n = await queue.requeueStale(cfg.staleMinutes);
    if (n) console.log(`readus în coadă: ${n} joburi abandonate`);
  } catch (e) { console.error(String(e)); }
}

console.log(`worker ${cfg.workerId} pornit; tipuri: ${Object.keys(handlers).join(', ')}`);
await requeue();
const timer = setInterval(requeue, cfg.staleMinutes * 60_000);

while (!stopping) {
  try {
    const r = await runOnce(queue, handlers, cfg.workerId, cfg.retrySeconds);
    if (r === 'idle') await sleep(cfg.pollMs);
  } catch (e) {
    console.error(`eroare de coadă: ${String(e)}`);              // ex. Supabase indisponibil: așteptăm și reîncercăm
    await sleep(cfg.pollMs);
  }
}
clearInterval(timer);
console.log('worker oprit');
