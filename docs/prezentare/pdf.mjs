// Pasul 1 al PDF-ului prezentării: fotografiază fiecare slide din index.html în Chromium (Playwright din gstack), la
// rezoluție mare, și notează unde sunt linkurile. Rulat din worker/: `node ../docs/prezentare/pdf.mjs`, apoi pdf.py.
// De ce imagini: PDF-ul cu text făcut de Chromium arăta greșit pe Mac (textul ieșea din chenare, 13 dec); o imagine
// pe slide arată identic în orice cititor de PDF. Scrie worker/tmp/pdf/sNN.png și worker/tmp/pdf/linkuri.json.
import fs from 'node:fs'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { chromium } = require(`${process.env.HOME}/.claude/skills/gstack/node_modules/playwright`)

const OUT = 'tmp/pdf'                                  // worker/tmp/pdf, gitignored
const W = 1920, H = 1080                               // mărimea unui slide în index.html
const SCARA = 2                                        // 3840×2160 pe slide: clar și pe ecrane retina, și proiectat
fs.mkdirSync(OUT, { recursive: true })

const browser = await chromium.launch()
const page = await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: SCARA })).newPage()
await page.goto(new URL('./index.html', import.meta.url).href)
await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(1500)   // fonturile și imaginile încărcate
const slides = page.locator('.slide'), n = await slides.count()
// Linkurile fiecărui slide, ca dreptunghiuri relative la slide (în pixeli CSS), pentru zonele apăsabile din PDF
const linkuri = await page.evaluate(() => [...document.querySelectorAll('.slide')].map((s) => {
  const R = s.getBoundingClientRect()
  return [...s.querySelectorAll('a[href]')].map((a) => { const r = a.getBoundingClientRect(); return { url: a.href, x: r.left - R.left, y: r.top - R.top, w: r.width, h: r.height } })
}))
for (let i = 0; i < n; i++) await slides.nth(i).screenshot({ path: `${OUT}/s${String(i + 1).padStart(2, '0')}.png` })
fs.writeFileSync(`${OUT}/linkuri.json`, JSON.stringify({ w: W, h: H, slides: linkuri }, null, 1))
console.log(n, 'slide-uri,', linkuri.flat().length, 'linkuri')
await browser.close()
