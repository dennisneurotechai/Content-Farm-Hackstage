// Paginile încărcate separat (13 dec, viteza): pachetul de pornire are doar cele 4 file din bara de jos și login-ul;
// restul paginilor vin în bucăți separate, descărcate în fundal imediat după pornire (prefetchPages, din App),
// deci la navigare sunt deja în browser și nu apare niciun ecran gol. Folosit de App.tsx.
import { lazy, type ComponentType } from 'react'

const loaders: (() => Promise<unknown>)[] = []

/** Ca React.lazy, dar ține minte încărcătorul, ca prefetchPages să-l poată porni din timp. */
export function lazyPage(load: () => Promise<{ default: ComponentType }>) {
  loaders.push(load)
  return lazy(load)
}

/** Descarcă în fundal toate paginile separate, când browserul e liber (fără să încetinească prima pagină). */
export function prefetchPages() {
  const go = () => loaders.forEach((l) => { l().catch(() => {}) })   // o bucată care pică se reîncearcă la navigare
  if ('requestIdleCallback' in window) window.requestIdleCallback(go, { timeout: 2500 })
  else setTimeout(go, 1500)
}
