/*
  lightbox.js · galeria capturilor din aplicație: orice buton [data-zoom] deschide captura mare
  într-un <dialog> nativ (focus captiv, Esc și fundal estompat gratis), cu navigare între toate capturile
  (butoane anterior/următor, săgețile stânga/dreapta) și contorul „n / total”.
  Atinge: butoanele [data-zoom] (sursa WebP, JPG de rezervă, dimensiuni) și dialogul [data-lightbox].
  Dialogul pornește din locul capturii pe care s-a dat clic (transform-origin calculat).
*/

/** Leagă butoanele de mărire de dialog și navigarea dintre capturi. */
export function initLightbox() {
  const dialog = document.querySelector('[data-lightbox]');
  if (!dialog || typeof dialog.showModal !== 'function') return;
  const img = dialog.querySelector('[data-lightbox-img]');
  const webp = dialog.querySelector('[data-lightbox-webp]');
  const close = dialog.querySelector('[data-lightbox-close]');
  const prev = dialog.querySelector('[data-lightbox-prev]');
  const next = dialog.querySelector('[data-lightbox-next]');
  const count = dialog.querySelector('[data-lightbox-count]');
  const items = [...document.querySelectorAll('[data-zoom]')];
  let index = 0;

  /** Pune în dialog captura cu indexul `i` (circular) și actualizează contorul și eticheta. */
  const show = (i) => {
    index = (i + items.length) % items.length;
    const btn = items[index];
    const thumb = btn.querySelector('img');
    webp.srcset = btn.dataset.zoom;          // varianta mare, WebP
    img.src = btn.dataset.zoomFallback;      // JPG pentru browserele fără WebP
    img.width = Number(btn.dataset.zoomW);   // dimensiunile reale: fără salt de layout
    img.height = Number(btn.dataset.zoomH);
    img.alt = thumb?.alt || '';
    dialog.setAttribute('aria-label', thumb?.alt || 'Captură mărită');
    if (count) count.textContent = `${index + 1} / ${items.length}`;
  };

  items.forEach((btn, i) => {
    btn.addEventListener('click', () => {
      show(i);
      const r = btn.getBoundingClientRect();
      dialog.showModal();
      // Originea animației = centrul capturii pe care s-a dat clic, raportat la dialog (setată înainte de primul cadru)
      const d = dialog.getBoundingClientRect();
      dialog.style.transformOrigin = `${r.left + r.width / 2 - d.left}px ${r.top + r.height / 2 - d.top}px`;
      close.focus();
    });
  });

  prev?.addEventListener('click', () => show(index - 1));
  next?.addEventListener('click', () => show(index + 1));
  dialog.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); show(index - 1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); show(index + 1); }
  });
  close.addEventListener('click', () => dialog.close());
  // Clic pe fundal (în afara imaginii și a barei) închide dialogul
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  // Focusul revine pe captura afișată ultima (aceea pe care o vede omul când închide)
  dialog.addEventListener('close', () => items[index]?.focus({ preventScroll: true }));
}
