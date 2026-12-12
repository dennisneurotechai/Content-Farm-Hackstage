/*
  motion.js · utilitare comune pentru mișcare, folosite de toate modulele din assets/js/modules.
  Centralizează preferința „prefers-reduced-motion” și observatorul de intrare în ecran, ca să nu fie duplicate.
*/

// Interogarea media pentru utilizatorii care cer mișcare redusă (se poate schimba în timp ce pagina e deschisă)
const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

/** Întoarce true dacă utilizatorul a cerut mișcare redusă (verificat la fiecare apel, nu doar la pornire). */
export const prefersReducedMotion = () => reduceQuery.matches;

/** Abonează o funcție la schimbarea preferinței de mișcare; primește noua valoare (true = redusă). */
export const onMotionChange = (fn) => reduceQuery.addEventListener('change', () => fn(reduceQuery.matches));

/**
 * Apelează `fn(el)` o singură dată, când elementul intră în ecran (prag și margine configurabile).
 * Folosit de contoare, glisor și scrierea brief-ului.
 */
export function whenVisible(el, fn, { threshold = 0.35, rootMargin = '0px' } = {}) {
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.isIntersecting) {
        io.unobserve(e.target); // o singură dată
        fn(e.target);
      }
    }
  }, { threshold, rootMargin });
  io.observe(el);
  return io;
}

/** Curba de ieșire lină folosită la animațiile din JS (aceeași senzație ca --ease din CSS). */
export const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
