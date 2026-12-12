/*
  hero.js · telefonul din hero care rulează cadrele clipului „Evadarea spre Beach, Please!” ca un story,
  plus parallax-ul discret al cadrelor din spate.
  Atinge: [data-player] (cadre .phone__frame, segmente .phone__bars, legenda, butonul de pauză), [data-parallax].
  Accesibilitate: buton de oprire (WCAG 2.2.2), se oprește singur în afara ecranului și când tabul e ascuns;
  cu mișcare redusă nu pornește singur (utilizatorul poate apăsa „Redă”).
*/
import { prefersReducedMotion, onMotionChange } from './motion.js';

// Cât stă un cadru pe ecran (ms); aceeași valoare intră în CSS prin --dur, pentru segmentul de progres
const FRAME_MS = 3200;

/** Pornește playerul și parallax-ul. */
export function initHero() {
  const player = document.querySelector('[data-player]');
  if (player) setupPlayer(player);
  setupParallax();
}

/** Încarcă imaginile amânate (data-src / data-srcset) ale unui <picture>. */
function hydrate(picture) {
  picture.querySelectorAll('source[data-srcset]').forEach((s) => { s.srcset = s.dataset.srcset; s.removeAttribute('data-srcset'); });
  const img = picture.querySelector('img[data-src]');
  if (img) { img.src = img.dataset.src; img.removeAttribute('data-src'); }
}

/** Playerul: schimbă cadrul activ la FRAME_MS, ține segmentele și legenda sincronizate. */
function setupPlayer(player) {
  const frames = [...player.querySelectorAll('.phone__frame')];
  const bars = [...player.querySelectorAll('.phone__bars span')];
  const caption = player.querySelector('[data-player-caption]');
  const btn = player.querySelector('[data-player-toggle]');
  if (frames.length < 2 || !btn) return;

  player.style.setProperty('--dur', `${FRAME_MS}ms`);
  let index = 0;
  let timer = null;
  let userPaused = prefersReducedMotion(); // cu mișcare redusă pornim oprit
  let inView = true;

  // Cadrele 2..7 se încarcă după ce pagina e gata, ca să nu concureze cu imaginea principală (LCP)
  const hydrateAll = () => frames.forEach(hydrate);
  if (document.readyState === 'complete') hydrateAll();
  else window.addEventListener('load', hydrateAll, { once: true });

  /** Arată cadrul `i`: clase pe cadre și segmente, legenda, repornește animația segmentului. */
  const show = (i) => {
    index = (i + frames.length) % frames.length;
    frames.forEach((f, k) => f.classList.toggle('is-active', k === index));
    bars.forEach((b, k) => {
      b.classList.toggle('is-done', k < index);
      b.classList.remove('is-active');
    });
    void bars[index]?.offsetWidth; // forțează reflow, ca animația segmentului să o ia de la zero
    bars[index]?.classList.add('is-active');
    if (caption) caption.textContent = frames[index].dataset.caption || '';
  };

  const playing = () => !userPaused && inView && !document.hidden;

  /** Pornește sau oprește temporizatorul după starea curentă și actualizează butonul. */
  const sync = () => {
    clearInterval(timer);
    timer = null;
    if (playing()) timer = setInterval(() => show(index + 1), FRAME_MS);
    player.classList.toggle('is-paused', !playing());
    const paused = userPaused;
    btn.setAttribute('aria-label', paused ? 'Redă cadrele clipului' : 'Oprește derularea cadrelor');
    btn.querySelector('use').setAttribute('href', paused ? '#i-play' : '#i-pause');
  };

  btn.hidden = false; // butonul apare doar când JS-ul poate controla playerul
  btn.addEventListener('click', () => {
    userPaused = !userPaused;
    if (!userPaused) show(index + 1); // la reluare trecem imediat la cadrul următor, ca reacția să se vadă
    sync();
  });

  // Oprim când hero-ul iese din ecran sau tabul e ascuns (economie de baterie și CPU)
  new IntersectionObserver(([e]) => { inView = e.isIntersecting; sync(); }, { threshold: 0.1 }).observe(player);
  document.addEventListener('visibilitychange', sync);
  onMotionChange((reduced) => { if (reduced) { userPaused = true; sync(); } });

  show(0);
  sync();
}

/** Parallax pe cadrele din spatele telefonului: deplasare verticală proporțională cu derularea. */
function setupParallax() {
  const els = [...document.querySelectorAll('[data-parallax]')];
  if (!els.length) return;
  let ticking = false;

  const update = () => {
    ticking = false;
    if (prefersReducedMotion()) return;
    const y = window.scrollY;
    if (y > window.innerHeight * 1.2) return; // hero-ul nu se mai vede: nu mai calculăm
    for (const el of els) el.style.setProperty('--py', `${(y * Number(el.dataset.parallax)).toFixed(1)}px`);
  };
  window.addEventListener('scroll', () => {
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
  }, { passive: true });
}
