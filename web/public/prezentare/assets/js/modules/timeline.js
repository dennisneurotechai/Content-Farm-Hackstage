/*
  timeline.js · cronologia „Cum funcționează”: linia se umple pe măsură ce derulezi,
  iar fiecare pas se „aprinde” (clasa .is-active, o singură dată) când ajunge în zona de citire. Pasul 1 își scrie brief-ul literă cu literă.
  Atinge: [data-timeline], [data-step], .timeline__fill (variabila --progress), [data-typewriter].
  Cu mișcare redusă: toate pașii activi, linia plină, textul brief-ului afișat întreg.
*/
import { prefersReducedMotion } from './motion.js';

// Linia de activare: un pas se aprinde când partea lui de sus trece de 70% din înălțimea ecranului
const ACTIVATE_AT = 0.7;
// Viteza de scriere a brief-ului (ms pe caracter)
const TYPE_MS = 22;

/** Leagă cronologia de derulare. */
export function initTimeline() {
  const timeline = document.querySelector('[data-timeline]');
  if (!timeline) return;
  const steps = [...timeline.querySelectorAll('[data-step]')];
  const fill = timeline.querySelector('.timeline__fill');
  const typer = timeline.querySelector('[data-typewriter]');

  if (prefersReducedMotion()) {
    steps.forEach((s) => s.classList.add('is-active'));
    fill?.style.setProperty('--progress', '1');
    return;
  }

  let typed = false;
  let ticking = false;

  const update = () => {
    ticking = false;
    const vh = window.innerHeight;
    const r = timeline.getBoundingClientRect();
    // Cât din cronologie a trecut de linia de activare (0..1)
    const p = Math.min(1, Math.max(0, (vh * ACTIVATE_AT - r.top) / r.height));
    fill?.style.setProperty('--progress', p.toFixed(4));

    for (const s of steps) {
      if (s.classList.contains('is-active')) continue; // un pas aprins rămâne aprins (nu se stinge la derulare în sus)
      const active = s.getBoundingClientRect().top < vh * ACTIVATE_AT;
      if (active) s.classList.add('is-active');
      if (active && s.contains(typer) && !typed) { typed = true; typeWriter(typer); }
    }
  };

  const onScroll = () => {
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
  update();
}

/**
 * Scrie textul elementului literă cu literă. Textul complet rămâne disponibil cititoarelor de ecran
 * printr-un span .sr-only; partea animată e aria-hidden.
 */
function typeWriter(el) {
  const full = el.textContent.trim();
  const sr = document.createElement('span');
  sr.className = 'sr-only';
  sr.textContent = full;
  const visual = document.createElement('span');
  visual.setAttribute('aria-hidden', 'true');
  const caret = document.createElement('span');
  caret.className = 'caret';
  caret.setAttribute('aria-hidden', 'true');
  el.replaceChildren(sr, visual, caret);

  let i = 0;
  const tick = () => {
    i += 1;
    visual.textContent = full.slice(0, i);
    if (i < full.length) setTimeout(tick, TYPE_MS);
    else setTimeout(() => caret.remove(), 1200); // cursorul dispare după ce textul e gata
  };
  tick();
}
