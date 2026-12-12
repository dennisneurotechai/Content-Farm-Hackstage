/*
  carousel.js · caruselul orizontal cu cele șapte cadre ale clipului (scroll-snap nativ).
  Atinge: [data-carousel-track] (derulare), butoanele [data-carousel-prev]/[data-carousel-next], contorul [data-carousel-count].
  Derularea rămâne nativă (deget, trackpad, Shift+rotiță, săgeți când lista are focus); JS-ul adaugă doar butoanele și contorul.
*/
import { prefersReducedMotion } from './motion.js';

/** Leagă fiecare carusel din pagină. */
export function initCarousel() {
  document.querySelectorAll('[data-carousel]').forEach(setup);
}

/** Un carusel: butoane anterior/următor, contor „n / total” și starea butoanelor la capete. */
function setup(root) {
  const track = root.querySelector('[data-carousel-track]');
  const prev = root.querySelector('[data-carousel-prev]');
  const next = root.querySelector('[data-carousel-next]');
  const count = root.querySelector('[data-carousel-count]');
  if (!track) return;
  const items = [...track.children];

  /** Indexul primului cadru vizibil, după poziția de derulare. */
  const current = () => {
    const left = track.scrollLeft + parseFloat(getComputedStyle(track).scrollPaddingInlineStart || '0');
    let best = 0;
    items.forEach((it, i) => { if (Math.abs(it.offsetLeft - left) < Math.abs(items[best].offsetLeft - left)) best = i; });
    return best;
  };

  /** Derulează la cadrul `i` (cu sau fără animație, după preferința de mișcare). */
  const go = (i) => {
    const idx = Math.min(items.length - 1, Math.max(0, i));
    const pad = parseFloat(getComputedStyle(track).scrollPaddingInlineStart || '0');
    track.scrollTo({ left: items[idx].offsetLeft - pad, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  };

  let ticking = false;
  const update = () => {
    ticking = false;
    const max = track.scrollWidth - track.clientWidth;
    root.classList.toggle('is-static', max <= 2); // totul încape: ascundem butoanele și contorul
    if (prev) prev.disabled = track.scrollLeft <= 2;
    if (next) next.disabled = track.scrollLeft >= max - 2;
    // La capătul din dreapta, ultimul cadru e „curent” chiar dacă nu e aliniat la stânga
    const i = track.scrollLeft >= max - 2 ? items.length - 1 : current();
    if (count) count.textContent = `${i + 1} / ${items.length}`;
  };

  prev?.addEventListener('click', () => go(current() - 1));
  next?.addEventListener('click', () => go(current() + 1));
  track.addEventListener('scroll', () => {
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
  }, { passive: true });
  window.addEventListener('resize', update, { passive: true });
  update();
}
