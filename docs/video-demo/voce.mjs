// Narațiunea video-ului demo: câte un MP3 pe scenă, cu una dintre două voci.
//   node --env-file=.env ../docs/video-demo/voce.mjs --avatar Selly    vocea clonată a artistului (avatars.voice_id), cu acordul lui
//   node --env-file=.env ../docs/video-demo/voce.mjs <generated_voice_id>  vocea sintetică din Voice Design (varianta veche)
// Rulat din worker/. Citește narratiune.json (textul și pronunțiile), scrie worker/tmp/video/<id>.mp3 și duratele în durate.json.
// Cu --avatar, fișierele vechi se refac. Opțional, al treilea argument: id-ul unei singure scene (probă).
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'

const KEY = process.env.ELEVENLABS_API_KEY                       // cheia din worker/.env, nu iese din proces
const H = { 'xi-api-key': KEY, 'Content-Type': 'application/json' }
const OUT = 'tmp/video'                                          // temporarele video-ului, în worker/tmp (gitignored)
const { scene, pronuntie = {} } = JSON.parse(fs.readFileSync(new URL('./narratiune.json', import.meta.url)))
const AVATAR = process.argv[2] === '--avatar' ? process.argv[3] : null
const DOAR = AVATAR ? process.argv[4] : null                     // o singură scenă, pentru probă
// Modelul și setările: clona artistului merge pe Eleven v4, ca în pipeline (v3 sună urât pe clona lui Selly)
const MODEL = AVATAR ? 'eleven_v4' : 'eleven_multilingual_v2'
const SETARI = AVATAR ? { stability: 0.5, similarity_boost: 0.9 } : { stability: 0.5, similarity_boost: 0.8, style: 0.15, speed: 1.0 }

/** Textul trimis la TTS: numele scrise cum se pronunță (narratiune.json, „pronuntie”), ex. Selly → Șeli. */
export const rostit = (text, map = pronuntie) => Object.entries(map).reduce((t, [scris, spus]) => t.replaceAll(scris, spus), text)

// Vocea: clona avatarului din Supabase, sau vocea sintetică (salvată o dată în cont din previzualizare).
let voice = process.argv[2]
if (AVATAR) {
  const r = await fetch(`${process.env.SUPABASE_URL}/rest/v1/avatars?name=eq.${encodeURIComponent(AVATAR)}&select=voice_id,consent`,
    { headers: { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}` } })
  const [av] = await r.json()
  if (!av?.voice_id) throw new Error(`avatarul ${AVATAR} nu are voce clonată`)
  if (!av.consent) throw new Error(`avatarul ${AVATAR} nu are acord: vocea lui nu se folosește`)   // regula evenimentului
  voice = av.voice_id
} else if (fs.existsSync(`${OUT}/voice_id`)) voice = fs.readFileSync(`${OUT}/voice_id`, 'utf8').trim()
else {
  const r = await fetch('https://api.elevenlabs.io/v1/text-to-voice', { method: 'POST', headers: H,
    body: JSON.stringify({ voice_name: 'Content Farm narator demo', voice_description: 'Narator sintetic pentru video-ul demo Neurotech AI', generated_voice_id: voice }) })
  const d = await r.json()
  if (!r.ok) throw new Error(`salvarea vocii: ${r.status} ${JSON.stringify(d).slice(0, 200)}`)
  voice = d.voice_id; fs.writeFileSync(`${OUT}/voice_id`, voice)
}

// Câte un fișier pe scenă; scenele fără text (clipul-vedetă cu sunetul lui) se sar.
const durate = fs.existsSync(`${OUT}/durate.json`) ? JSON.parse(fs.readFileSync(`${OUT}/durate.json`, 'utf8')) : {}
for (const s of scene) {
  if (!s.text || (DOAR && s.id !== DOAR)) continue
  const f = `${OUT}/${s.id}.mp3`
  if (AVATAR || !fs.existsSync(f)) {
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_192`, { method: 'POST', headers: H,
      body: JSON.stringify({ text: rostit(s.text), model_id: MODEL, language_code: 'ro', voice_settings: SETARI }) })
    if (!r.ok) throw new Error(`TTS ${s.id}: ${r.status} ${(await r.text()).slice(0, 200)}`)
    fs.writeFileSync(f, Buffer.from(await r.arrayBuffer()))
  }
  durate[s.id] = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString())
  console.log(s.id, durate[s.id].toFixed(2), 's')
}
fs.writeFileSync(`${OUT}/durate.json`, JSON.stringify(durate, null, 1))
