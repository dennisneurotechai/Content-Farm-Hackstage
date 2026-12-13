// Verificarea de așezare a prezentării (index.html), înainte de PDF: pe fiecare slide, spațiul dintre blocurile așezate
// unul sub altul și față de subsol trebuie să fie de cel puțin GOL_MIN pixeli, iar niciun text nu are voie să iasă din
// cutia lui. Un spațiu de 0 arată bine în Chromium, dar pe Mac textul ajunge peste chenare (13 dec).
// Rulat din worker/: `node ../docs/prezentare/verifica.mjs`; iese cu cod 1 dacă găsește ceva.
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { chromium } = require(`${process.env.HOME}/.claude/skills/gstack/node_modules/playwright`)

const GOL_MIN = 24                                     // pixeli liberi între două blocuri vecine (slide de 1920×1080)
const browser = await chromium.launch()
const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage()
await page.goto(new URL('./index.html', import.meta.url).href)
await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(1200)
const probleme = await page.evaluate((GOL_MIN) => {
  const out = []
  document.querySelectorAll('.slide').forEach((sl, i) => {
    // blocurile din fluxul vertical al slide-ului (subsolul e ultimul reper); doar slide-urile pe coloană
    const kids = [...sl.children].filter((e) => getComputedStyle(e).position !== 'absolute' && e.getBoundingClientRect().height > 0)
    if (getComputedStyle(sl).flexDirection === 'column') for (let k = 1; k < kids.length; k++) {
      const a = kids[k - 1].getBoundingClientRect(), b = kids[k].getBoundingClientRect()
      const gol = Math.round(b.top - a.bottom)
      if (gol < GOL_MIN && a.left < b.right && b.left < a.right) out.push(`slide ${i + 1}: doar ${gol}px între „${kids[k - 1].textContent.trim().slice(0, 30)}” și blocul următor`)
    }
    const S = sl.getBoundingClientRect()
    sl.querySelectorAll('*').forEach((e) => {            // nimic nu iese din slide
      const r = e.getBoundingClientRect()
      if (r.width && (r.bottom > S.bottom + 1 || r.right > S.right + 1) && getComputedStyle(e).position !== 'absolute') out.push(`slide ${i + 1}: „${(e.textContent || e.tagName).trim().slice(0, 30)}” iese din slide`)
    })
  })
  return out
}, GOL_MIN)
await browser.close()
console.log(probleme.length ? probleme.join('\n') : 'așezarea e în regulă pe toate slide-urile')
process.exit(probleme.length ? 1 : 0)
