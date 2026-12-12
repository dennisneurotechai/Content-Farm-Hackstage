/*
  counters.js · cifrele care cresc de la 0 când intră în ecran.
  Atinge: elementele [data-count]. Valoarea finală e deja scrisă în HTML (fără JS și pentru motoarele de căutare);
  JS-ul o pune pe 0 doar pentru cifrele încă nevăzute și o animă când apar. Cu mișcare redusă nu face nimic.
*/
import { prefersReducedMotion, whenVisible, easeOutCubic } from './motion.js';

// Durata animației unei cifre (ms)
const DURATION = 1400;

/** Pregătește și animă toate cifrele din pagină. */
export function initCounters() {
  const els = [...document.querySelectorAll('[data-count]')];
  if (!els.length || prefersReducedMotion()) return;

  for (const el of els) {
    const target = Number(el.dataset.count);
    if (!Number.isFinite(target)) continue;
    if (el.getBoundingClientRect().top < window.innerHeight) continue; // deja în ecran: o lăsăm cum e
    el.textContent = '0';
    whenVisible(el, () => animate(el, target), { threshold: 0.6 });
  }
}

/** Animă textul elementului de la 0 la `target` cu ieșire lină. */
function animate(el, target) {
  const start = performance.now();
  const frame = (now) => {
    const t = Math.min(1, (now - start) / DURATION);
    el.textContent = String(Math.round(easeOutCubic(t) * target));
    if (t < 1) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
