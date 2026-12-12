/*
  reveal.js · apariția secțiunilor la derulare (IntersectionObserver).
  Atinge: elementele cu [data-reveal]. Ascunde DOAR ce e încă sub marginea ecranului la pornire
  (clasa .reveal-pending), ca pagina să nu fie niciodată goală; apoi adaugă .is-in când elementul intră în ecran.
  Cu mișcare redusă nu ascunde nimic.
*/
import { prefersReducedMotion } from './motion.js';

// Pauza dintre elementele frați care apar împreună (efect de cascadă), în secunde
const STAGGER = 0.08;
// Cascada nu crește la nesfârșit în liste lungi
const MAX_STEPS = 5;

/** Pornește observatorul pentru toate elementele [data-reveal] de sub ecran. */
export function initReveal() {
  const items = [...document.querySelectorAll('[data-reveal]')];
  if (!items.length || prefersReducedMotion() || !('IntersectionObserver' in window)) return;

  const vh = window.innerHeight;
  const pending = items.filter((el) => el.getBoundingClientRect().top > vh * 0.92); // doar ce nu se vede încă

  // Întârzierea în cascadă: poziția elementului printre frații lui care au și ei [data-reveal]
  for (const el of pending) {
    const siblings = [...el.parentElement.children].filter((c) => c.hasAttribute('data-reveal'));
    const i = Math.min(siblings.indexOf(el), MAX_STEPS);
    if (i > 0) el.style.setProperty('--d', `${(i * STAGGER).toFixed(2)}s`);
    el.classList.add('reveal-pending');
  }

  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      e.target.classList.add('is-in');
      io.unobserve(e.target);
    }
  }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
  pending.forEach((el) => io.observe(el));
}
