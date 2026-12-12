// Înregistrarea ecranelor pentru video-ul demo: deschide aplicația live într-un Chromium headless (Playwright din gstack),
// câte un context cu înregistrare video pe scenă, și face pașii scenariului (derulări line, cursor vizibil, click-uri).
// Rulat din worker/ cu `node --env-file=.env ../docs/video-demo/inregistreaza.mjs` după voce.mjs (folosește durate.json).
// Contul: utilizatorul QA temporar (parola în tmp/qa-pw), creat înainte și șters după. Nu scrie nimic în aplicație.
import fs from 'node:fs'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { chromium } = require(`${process.env.HOME}/.claude/skills/gstack/node_modules/playwright`)  // Playwright-ul deja instalat în gstack

const SITE = 'https://hackstage.neurotechagency.net'
const OUT = 'tmp/video'                                             // worker/tmp/video, gitignored
const PAD = 2.5                                                     // secunde de ecran în plus față de narațiune
const durate = JSON.parse(fs.readFileSync(`${OUT}/durate.json`, 'utf8'))
const EMAIL = 'qa-lab@neurotech.invalid', PAROLA = fs.readFileSync('tmp/qa-pw', 'utf8').trim()
const HERO_BRIEF = 'aac47ecc-15f2-4a9e-8ce2-c3667e9e6a46', HERO_CLIP = '5c4f76a2-d781-41af-8bf3-831c8199541e'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// Cursorul vizibil: un cerc care urmărește mouse-ul (Playwright nu desenează cursorul în înregistrare).
const CURSOR = `addEventListener('DOMContentLoaded', () => {
  const c = document.createElement('div'); c.id = 'demo-cursor'
  c.style.cssText = 'position:fixed;left:-50px;top:-50px;width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:50%;background:rgba(46,68,206,.28);border:2px solid rgba(46,68,206,.85);z-index:2147483647;pointer-events:none;transition:transform .15s'
  document.body.appendChild(c)
  addEventListener('mousemove', (e) => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px' }, true)
  addEventListener('mousedown', () => { c.style.transform = 'scale(.7)' }, true)
  addEventListener('mouseup', () => { c.style.transform = 'none' }, true)
})`

// Derulare lină (ease-in-out) a containerului care se derulează: documentul pe desktop, main.page pe mobil.
async function scroll(page, px, ms) {
  await page.evaluate(([px, ms]) => new Promise((done) => {
    const m = document.querySelector('main.page')
    const el = m && m.scrollHeight > m.clientHeight + 2 && getComputedStyle(m).overflowY !== 'visible' ? m : document.scrollingElement
    const from = el.scrollTop, to = Math.min(from + px, el.scrollHeight - el.clientHeight), t0 = performance.now()
    const step = (t) => { const k = Math.min(1, (t - t0) / ms), e = k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2
      el.scrollTop = from + (to - from) * e; k < 1 ? requestAnimationFrame(step) : done() }
    requestAnimationFrame(step)
  }), [px, ms])
}
// Mută cursorul lin până pe un element și, opțional, dă click.
async function point(page, sel, click = false) {
  const b = await page.locator(sel).first().boundingBox({ timeout: 2500 }).catch(() => null); if (!b) return   // lipsă pe pagină: scena merge mai departe
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 30 })
  if (click) { await sleep(250); await page.mouse.down(); await sleep(90); await page.mouse.up() }
}

const browser = await chromium.launch()
// Autentificarea o dată; contextele scenelor pornesc cu aceeași sesiune.
const login = await browser.newContext({ viewport: { width: 1440, height: 810 } })
const lp = await login.newPage(); await lp.goto(SITE)
await lp.getByRole('textbox', { name: 'Email' }).fill(EMAIL)
await lp.getByRole('textbox', { name: 'Parola' }).fill(PAROLA); await lp.getByRole('button', { name: 'Intră' }).click()
await lp.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 20000 }).catch(() => {}); await sleep(2500)
const state = await login.storageState(); await login.close()

// O scenă: context nou cu video, pregătire (încărcarea, neînregistrată în timpul util), apoi pașii, cronometrați.
const start = fs.existsSync(`${OUT}/start.json`) ? JSON.parse(fs.readFileSync(`${OUT}/start.json`, 'utf8')) : {}   // reluabil: scenele gata se sar
async function scena(id, { mobil = false, url, pasi }) {
  if (fs.existsSync(`${OUT}/${id}.webm`) && start[id] != null) return
  // Desktop la 1440×810 (textul iese mare după scalarea la 1080p în montaj); mobilul la 700 px lățime, sub pragul de 720 px al aspectului de telefon.
  // Înregistrarea are exact mărimea ferestrei: Playwright nu scalează cadrele, doar le pune pe un fundal gri.
  const vp = mobil ? { width: 700, height: 1244 } : { width: 1440, height: 810 }
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, storageState: state, hasTouch: mobil,
    recordVideo: { dir: `${OUT}/rec-${id}`, size: vp } })
  const t0 = Date.now(); const page = await ctx.newPage(); await page.addInitScript(CURSOR)
  await page.goto(SITE + url, { waitUntil: 'load' }).catch(() => {}); await sleep(4500)   // imaginile și video-urile leneșe
  await page.mouse.move(vp.width * 0.62, vp.height * 0.55)
  start[id] = (Date.now() - t0) / 1000                                // de aici începe partea folosită în montaj
  const T = ((durate[id] ?? 6) + PAD) * 1000
  await pasi(page, T); await sleep(400)
  const v = page.video(); await ctx.close(); fs.renameSync(await v.path(), `${OUT}/${id}.webm`)
  fs.rmSync(`${OUT}/rec-${id}`, { recursive: true, force: true }); console.log(id, 'gata, start', start[id].toFixed(2))
  fs.writeFileSync(`${OUT}/start.json`, JSON.stringify(start, null, 1))
}

await scena('s1-brief', { url: '/briefuri', pasi: async (p, T) => {
  await sleep(1500); await point(p, 'text=+ Brief', true); await sleep(2200)
  await scroll(p, 500, T * 0.35); await sleep(T * 0.1); await scroll(p, 600, T * 0.3) } })
await scena('s2-avatar', { url: '/avatare', pasi: async (p, T) => {
  await sleep(1200); await point(p, 'text=Selly', true); await sleep(2500)
  await scroll(p, 700, T * 0.35); await sleep(T * 0.05); await scroll(p, 800, T * 0.3) } })
await scena('s3-storyboard', { url: `/briefuri/${HERO_BRIEF}`, pasi: async (p, T) => {
  await sleep(T * 0.12); await scroll(p, 420, T * 0.25); await point(p, 'text=Cadre-cheie'); await sleep(T * 0.15)
  await scroll(p, 520, T * 0.25); await sleep(T * 0.15) } })
await scena('s5-clip', { url: `/clipuri/${HERO_CLIP}`, pasi: async (p, T) => {
  await sleep(T * 0.15); await point(p, 'textarea, input[type=text]'); await sleep(T * 0.2)
  await point(p, 'text=/Premiere/'); await sleep(T * 0.15); await scroll(p, 600, T * 0.3) } })
await scena('s6-clipping', { url: '/clipping', pasi: async (p, T) => {
  await sleep(T * 0.12); await scroll(p, 560, T * 0.25); await point(p, 'text=Headline'); await sleep(T * 0.12)
  await scroll(p, 700, T * 0.3); await sleep(T * 0.1) } })
await scena('s7-trenduri', { url: '/trenduri', pasi: async (p, T) => {
  await sleep(T * 0.12); await point(p, 'text=Folosește în brief'); await sleep(T * 0.15)
  await scroll(p, 900, T * 0.45); await sleep(T * 0.1) } })
await scena('s8-mobil', { mobil: true, url: '/clipuri', pasi: async (p, T) => {
  await sleep(T * 0.15); await scroll(p, 900, T * 0.6); await sleep(T * 0.1) } })

fs.writeFileSync(`${OUT}/start.json`, JSON.stringify(start, null, 1))
await browser.close()
