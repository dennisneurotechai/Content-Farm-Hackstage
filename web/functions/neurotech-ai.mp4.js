// Funcție Cloudflare Pages pentru /neurotech-ai.mp4 (video-ul demo trimis juriului, din public/).
// Servirea statică a Pages răspunde fără suport pentru cereri pe bucăți (Range), iar Safari pe iPhone
// nu pornește un video fără răspunsuri 206. Aici luăm fișierul static prin env.ASSETS și răspundem
// la Range cu bucata cerută. Folosit doar de linkul din prezentare și din docs/13-predare.md (Cristian).

const TIP = 'video/mp4'  // tipul fișierului servit

// Antetele comune: tipul, anunțul că acceptăm bucăți, cache scurt pe CDN
function antete(extra) {
  return { 'Content-Type': TIP, 'Accept-Ranges': 'bytes', 'Cache-Control': 'public, max-age=300', ...extra }
}

// Citește „bytes=a-b”, „bytes=a-” sau „bytes=-n”; întoarce [start, sfârșit] inclusiv sau null dacă nu e valid
export function intervalCerut(antet, marime) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(antet || '')
  if (!m || (m[1] === '' && m[2] === '')) return null
  let start, sfarsit
  if (m[1] === '') { start = Math.max(0, marime - Number(m[2])); sfarsit = marime - 1 }   // ultimii n octeți
  else { start = Number(m[1]); sfarsit = m[2] === '' ? marime - 1 : Math.min(Number(m[2]), marime - 1) }
  if (start > sfarsit || start >= marime) return null
  return [start, sfarsit]
}

// GET și HEAD: fișierul întreg (200) sau bucata cerută (206); interval imposibil = 416
export async function onRequest({ request, env }) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405 })
  const fisier = await env.ASSETS.fetch(new Request(new URL('/neurotech-ai.mp4', request.url)))   // fișierul static din public/
  if (!fisier.ok) return fisier
  const date = await fisier.arrayBuffer()
  const marime = date.byteLength
  const antetRange = request.headers.get('Range')
  if (!antetRange) return new Response(request.method === 'HEAD' ? null : date, { status: 200, headers: antete({ 'Content-Length': String(marime) }) })
  const interval = intervalCerut(antetRange, marime)
  if (!interval) return new Response(null, { status: 416, headers: antete({ 'Content-Range': `bytes */${marime}` }) })
  const [start, sfarsit] = interval
  const bucata = date.slice(start, sfarsit + 1)
  return new Response(request.method === 'HEAD' ? null : bucata, { status: 206,
    headers: antete({ 'Content-Range': `bytes ${start}-${sfarsit}/${marime}`, 'Content-Length': String(bucata.byteLength) }) })
}
