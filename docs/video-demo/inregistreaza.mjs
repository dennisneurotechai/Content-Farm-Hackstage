// Înregistrarea ecranelor pentru video-ul demo: deschide aplicația live într-un Chromium headless (Playwright din gstack),
// câte un context cu înregistrare video pe scenă, și face pașii scenariului (derulări line, cursor vizibil, click-uri).
// Rulat din worker/ cu `node --env-file=.env ../docs/video-demo/inregistreaza.mjs` după voce.mjs (folosește durate.json).
// Contul: cel al juriului (web/src/lib/login.ts), același pe care îl vede oricine pe ecranul de intrare. Nu scrie nimic în aplicație.
// Scenele urmează interfața din 13 dec: meniul „Creează”, filele fișei de avatar, galeria cu săgeți, pagina emisiunii.
import fs from 'node:fs'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { chromium } = require(`${process.env.HOME}/.claude/skills/gstack/node_modules/playwright`)  // Playwright-ul deja instalat în gstack

const SITE = 'https://hackstage.neurotechagency.net'
const OUT = 'tmp/video'                                             // worker/tmp/video, gitignored
const PAD = 2.5                                                     // secunde de ecran în plus față de narațiune
const durate = JSON.parse(fs.readFileSync(`${OUT}/durate.json`, 'utf8'))
// Contul public al juriului: citit din web/src/lib/login.ts (JURY), singurul loc unde e scris
const [, EMAIL, PAROLA] = fs.readFileSync(new URL('../../web/src/lib/login.ts', import.meta.url), 'utf8').match(/JURY = \{ user: '([^']+)', password: '([^']+)' \}/)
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
async function scena(id, { mobil = false, url, pasi, pregatire }) {
  if (fs.existsSync(`${OUT}/${id}.webm`) && start[id] != null) return
  // Desktop la 1440×810 (textul iese mare după scalarea la 1080p în montaj); mobilul la 700 px lățime, sub pragul de 720 px al aspectului de telefon.
  // Înregistrarea are exact mărimea ferestrei: Playwright nu scalează cadrele, doar le pune pe un fundal gri.
  const vp = mobil ? { width: 700, height: 1244 } : { width: 1440, height: 810 }
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, storageState: state, hasTouch: mobil,
    recordVideo: { dir: `${OUT}/rec-${id}`, size: vp } })
  const t0 = Date.now(); const page = await ctx.newPage(); await page.addInitScript(CURSOR)
  await page.goto(SITE + url, { waitUntil: 'load' }).catch(() => {}); await sleep(4500)   // imaginile și video-urile leneșe
  // Partea utilă începe abia când pagina e plină: fără schelete de încărcare și cu imaginile din ecran sosite
  await page.waitForFunction(() => !document.querySelector('.skeleton') && [...document.images].filter((i) => i.getBoundingClientRect().top < innerHeight).every((i) => i.complete), null, { timeout: 25000 }).catch(() => {})
  if (pregatire) await pregatire(page)
  await sleep(800)
  await page.mouse.move(vp.width * 0.62, vp.height * 0.55)
  start[id] = (Date.now() - t0) / 1000                                // de aici începe partea folosită în montaj
  const T = ((durate[id] ?? 6) + PAD) * 1000
  await pasi(page, T); await sleep(400)
  const v = page.video(); await ctx.close(); fs.renameSync(await v.path(), `${OUT}/${id}.webm`)
  fs.rmSync(`${OUT}/rec-${id}`, { recursive: true, force: true }); console.log(id, 'gata, start', start[id].toFixed(2))
  fs.writeFileSync(`${OUT}/start.json`, JSON.stringify(start, null, 1))
}

// 1. Brief: lista, meniul „Creează”, formularul nou (ideea, scopul, distribuția, recuzita, referințele, stilul)
await scena('s1-brief', { url: '/briefuri', pasi: async (p, T) => {
  await sleep(1200); await point(p, '.create-btn', true); await sleep(1100); await point(p, 'text=Clip dintr-o idee', true); await sleep(1800)
  await scroll(p, 520, T * 0.28); await sleep(T * 0.08); await scroll(p, 620, T * 0.26); await sleep(T * 0.05); await scroll(p, 500, T * 0.15) } })
// 2. Avatarul: fișa lui Selly, planșele, apoi o planșă în galeria pe tot ecranul
await scena('s2-avatar', { url: '/avatare', pasi: async (p, T) => {
  await sleep(1100); await point(p, '.av-card', true); await sleep(2300)
  await scroll(p, 380, T * 0.22); await sleep(T * 0.06); await point(p, '.av-sheet-media', true); await sleep(T * 0.14)
  await p.keyboard.press('ArrowRight'); await sleep(T * 0.12); await p.keyboard.press('ArrowRight'); await sleep(T * 0.12); await p.keyboard.press('Escape') } })
// 3. Storyboard: pașii producției, cadrele-cheie în galerie cu săgeți, apoi video și montaj
await scena('s3-storyboard', { url: `/briefuri/${HERO_BRIEF}`,
  // cadrele-cheie mari se aduc dinainte, ca galeria să le arate pe loc la săgeată
  pregatire: (p) => p.evaluate(() => Promise.all([...document.querySelectorAll('.bf-thumbs a.bf-thumb')].slice(0, 4).map((a) => new Promise((ok) => { const i = new Image(); i.onload = i.onerror = ok; i.src = a.href })))),
  pasi: async (p, T) => {
  await sleep(T * 0.1); await scroll(p, 300, T * 0.14); await point(p, '.bf-thumbs .bf-thumb', true); await sleep(T * 0.1)
  await point(p, '.gal-next', true); await sleep(T * 0.09); await point(p, '.gal-next', true); await sleep(T * 0.09); await p.keyboard.press('Escape'); await sleep(400)
  await scroll(p, 460, T * 0.2); await sleep(T * 0.12) } })
// 5. Clipul: cererea de modificare în cuvinte, exportul Premiere, variantele
await scena('s5-clip', { url: `/clipuri/${HERO_CLIP}`, pasi: async (p, T) => {
  await sleep(T * 0.15); await point(p, 'textarea, input[type=text]'); await sleep(T * 0.2)
  await point(p, 'text=/Premiere/'); await sleep(T * 0.15); await scroll(p, 600, T * 0.3) } })
// 6. Clipping: lista de clipuri, apoi pagina unei emisiuni cu momentele ei
await scena('s6-clipping', { url: '/clipuri', pasi: async (p, T) => {
  await sleep(T * 0.1); await scroll(p, 520, T * 0.18); await point(p, 'text=Deschide emisiunea', true); await sleep(T * 0.16)
  await scroll(p, 520, T * 0.22); await sleep(T * 0.06); await scroll(p, 560, T * 0.2); await sleep(T * 0.05) } })
// 7. Trenduri: propunerea de sus, apoi lista cu scoruri
await scena('s7-trenduri', { url: '/trenduri', pasi: async (p, T) => {
  await sleep(T * 0.12); await point(p, 'text=Folosește în brief'); await sleep(T * 0.15)
  await scroll(p, 900, T * 0.45); await sleep(T * 0.1) } })
// 8. Pe telefon: clipurile de aprobat
await scena('s8-mobil', { mobil: true, url: '/clipuri', pasi: async (p, T) => {
  await sleep(T * 0.15); await scroll(p, 900, T * 0.6); await sleep(T * 0.1) } })

fs.writeFileSync(`${OUT}/start.json`, JSON.stringify(start, null, 1))
await browser.close()
