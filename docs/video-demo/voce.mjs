// Narațiunea video-ului demo: salvează vocea sintetică aleasă (Voice Design) și generează câte un MP3 pe scenă.
// Rulat din worker/ cu `node --env-file=.env ../docs/video-demo/voce.mjs <generated_voice_id|voice_id>`.
// Citește narratiune.json, scrie worker/tmp/video/<id>.mp3 și durata în worker/tmp/video/durate.json.
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'

const KEY = process.env.ELEVENLABS_API_KEY                       // cheia din worker/.env, nu iese din proces
const H = { 'xi-api-key': KEY, 'Content-Type': 'application/json' }
const OUT = 'tmp/video'                                          // temporarele video-ului, în worker/tmp (gitignored)
const MODEL = 'eleven_multilingual_v2'                           // același model TTS ca vocea din pipeline
const scene = JSON.parse(fs.readFileSync(new URL('./narratiune.json', import.meta.url))).scene

// Vocea: dacă primim un id de previzualizare, o salvăm o dată în cont; altfel e deja un voice_id.
let voice = process.argv[2]
if (fs.existsSync(`${OUT}/voice_id`)) voice = fs.readFileSync(`${OUT}/voice_id`, 'utf8').trim()
else {
  const r = await fetch('https://api.elevenlabs.io/v1/text-to-voice', { method: 'POST', headers: H,
    body: JSON.stringify({ voice_name: 'Content Farm narator demo', voice_description: 'Narator sintetic pentru video-ul demo Neurotech AI', generated_voice_id: voice }) })
  const d = await r.json()
  if (!r.ok) throw new Error(`salvarea vocii: ${r.status} ${JSON.stringify(d).slice(0, 200)}`)
  voice = d.voice_id; fs.writeFileSync(`${OUT}/voice_id`, voice)
}

// Câte un fișier pe scenă; scenele fără text (clipul-vedetă cu sunetul lui) se sar.
const durate = {}
for (const s of scene) {
  if (!s.text) continue
  const f = `${OUT}/${s.id}.mp3`
  if (!fs.existsSync(f)) {
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_192`, { method: 'POST', headers: H,
      body: JSON.stringify({ text: s.text, model_id: MODEL, language_code: 'ro', voice_settings: { stability: 0.5, similarity_boost: 0.8, style: 0.15, speed: 1.0 } }) })
    if (!r.ok) throw new Error(`TTS ${s.id}: ${r.status} ${(await r.text()).slice(0, 200)}`)
    fs.writeFileSync(f, Buffer.from(await r.arrayBuffer()))
  }
  durate[s.id] = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString())
  console.log(s.id, durate[s.id].toFixed(2), 's')
}
fs.writeFileSync(`${OUT}/durate.json`, JSON.stringify(durate, null, 1))
