/*
  main.js · punctul de intrare al JS-ului site-ului contentfarm.ro (modul ES, încărcat cu type="module", deci amânat).
  Folosit de: index.html. Pornește fiecare componentă interactivă doar dacă elementul ei există în pagină.
  O singură cerere de rețea (datele structurate, același domeniu); nu scrie cookie-uri sau localStorage.
*/
import { initReveal } from './modules/reveal.js';
import { initNav } from './modules/nav.js';
import { initHero } from './modules/hero.js';
import { initTimeline } from './modules/timeline.js';
import { initCounters } from './modules/counters.js';
import { initCompare } from './modules/compare.js';
import { initCarousel } from './modules/carousel.js';
import { initLightbox } from './modules/lightbox.js';
import { initStructuredData } from './modules/structured-data.js';

// Marcăm că JS-ul rulează: CSS-ul activează animațiile doar sub .js (fără JS pagina rămâne statică)
document.documentElement.classList.add('js');

// Fiecare componentă e izolată: o eroare într-una nu le oprește pe celelalte
const parts = [initReveal, initNav, initHero, initTimeline, initCounters, initCompare, initCarousel, initLightbox, initStructuredData];
for (const init of parts) {
  try {
    const r = init();
    if (r instanceof Promise) r.catch((err) => console.warn(`[contentfarm] ${init.name}:`, err)); // componentele asincrone
  } catch (err) {
    console.warn(`[contentfarm] ${init.name} nu a pornit:`, err); // avertisment, nu eroare: pagina merge și fără componentă
  }
}
