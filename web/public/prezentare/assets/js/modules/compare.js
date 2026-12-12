/*
  compare.js · glisorul „înainte / după” dintre poza făcută cu telefonul la eveniment și avatarul generat cu AI.
  Atinge: [data-compare] (variabila CSS --pos, clasele .is-dragging), [data-compare-range], seturile [data-set]
  și comutatorul [data-compare-tabs] (Selly / Dizo).
  Interacțiune: tragere cu degetul sau mouse-ul pe imagine (pointer events), tastatura pe inputul range
  (săgeți, Page Up/Down, Home/End). La prima apariție, linia se mișcă puțin ca să arate că e interactivă
  (doar fără mișcare redusă).
*/
import { setupTablist } from './tabs.js';
import { prefersReducedMotion, whenVisible, easeOutCubic } from './motion.js';

// Poziția de pornire a liniei (procente din lățime)
const START = 50;

/** Leagă glisorul și comutatorul de artist. */
export function initCompare() {
  const root = document.querySelector('[data-compare]');
  if (!root) return;
  const media = root.querySelector('[data-compare-media]');
  const range = root.querySelector('[data-compare-range]');
  const sets = [...root.querySelectorAll('[data-set]')];
  if (!media || !range) return;

  /** Mută linia la `v` procente și ține inputul și textul accesibil sincronizate. */
  const setPos = (v) => {
    const pos = Math.min(100, Math.max(0, v));
    root.style.setProperty('--pos', `${pos}%`);
    range.value = String(Math.round(pos));
    range.setAttribute('aria-valuetext', `${Math.round(pos)}% poza de la eveniment, ${100 - Math.round(pos)}% avatarul`);
  };

  // Orice interacțiune a omului oprește mișcarea de indiciu (altfel i-ar muta linia de sub deget)
  const stopHint = () => { root.dataset.touched = '1'; };
  ['pointerdown', 'keydown', 'focusin'].forEach((t) => root.addEventListener(t, stopHint));

  // Tastatura și cititoarele de ecran folosesc inputul nativ
  range.addEventListener('input', () => setPos(Number(range.value)));

  // Tragerea pe imagine: poziția = locul degetului/cursorului în lățimea imaginii
  const fromEvent = (e) => {
    const r = media.getBoundingClientRect();
    setPos(((e.clientX - r.left) / r.width) * 100);
  };
  media.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault(); // fără selecție de text și fără drag-and-drop nativ pe imagine
    media.setPointerCapture(e.pointerId); // urmărim mișcarea și dacă iese din imagine
    root.classList.add('is-dragging');
    fromEvent(e);
  });
  media.addEventListener('pointermove', (e) => { if (media.hasPointerCapture(e.pointerId)) fromEvent(e); });
  const end = (e) => {
    if (media.hasPointerCapture(e.pointerId)) media.releasePointerCapture(e.pointerId);
    root.classList.remove('is-dragging');
  };
  media.addEventListener('pointerup', end);
  media.addEventListener('dragstart', (e) => e.preventDefault()); // imaginea nu se „ridică” la tragere
  media.addEventListener('pointercancel', end);

  // Comutatorul Selly / Dizo: arată setul ales și actualizează legătura panoului cu fila
  const tablist = document.querySelector('[data-compare-tabs]');
  if (tablist) {
    setupTablist(tablist, (tab) => {
      const artist = tab.dataset.artist;
      sets.forEach((s) => { s.hidden = s.dataset.set !== artist; });
      root.setAttribute('aria-labelledby', tab.id);
      setPos(START);
    });
  }

  setPos(START);
  if (!prefersReducedMotion()) whenVisible(root, () => hint(setPos, () => root.dataset.touched === '1'), { threshold: 0.6 });
}

/** Mișcarea de indiciu: linia merge spre dreapta, apoi spre stânga și revine la mijloc; se oprește dacă `cancelled()`. */
function hint(setPos, cancelled) {
  const keys = [START, 72, 30, START]; // opririle animației, în procente
  const SEG = 650; // ms pe segment
  const t0 = performance.now();
  const frame = (now) => {
    if (cancelled()) return; // omul a pus mâna pe glisor: îl lăsăm unde l-a dus
    const t = (now - t0) / SEG;
    const i = Math.floor(t);
    if (i >= keys.length - 1) { setPos(START); return; }
    const k = easeOutCubic(t - i);
    setPos(keys[i] + (keys[i + 1] - keys[i]) * k);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
