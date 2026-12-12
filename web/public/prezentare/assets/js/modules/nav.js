/*
  nav.js · bara de navigare: meniul de pe telefon, legătura activă după secțiunea din ecran,
  culoarea pastilei (închisă peste secțiunile navy, albă peste cele deschise) și bara de progres a lecturii.
  Atinge: [data-header], [data-nav-toggle], [data-nav-links], .progress__bar.
*/

/** Leagă toate comportamentele barei de navigare. */
export function initNav() {
  const header = document.querySelector('[data-header]');
  const toggle = document.querySelector('[data-nav-toggle]');
  const links = document.querySelector('[data-nav-links]');
  if (!header || !toggle || !links) return;

  setupMenu(toggle, links);
  setupScrollSpy(links);
  setupScrollEffects(header);
}

/** Meniul de pe telefon: deschidere/închidere, Esc, clic pe fundal, focus întors pe buton. */
function setupMenu(toggle, links) {
  // Fundalul estompat din spatele meniului (creat aici, ca să nu stea în HTML fără JS)
  const scrim = document.createElement('div');
  scrim.className = 'nav-scrim';
  scrim.setAttribute('aria-hidden', 'true');
  document.body.append(scrim);

  const setOpen = (open, { focusToggle = false } = {}) => {
    toggle.setAttribute('aria-expanded', String(open));
    toggle.querySelector('.sr-only').textContent = open ? 'Închide meniul' : 'Meniu';
    links.classList.toggle('is-open', open);
    scrim.classList.toggle('is-open', open);
    if (open) links.querySelector('a')?.focus({ preventScroll: true });
    if (!open && focusToggle) toggle.focus();
  };

  toggle.addEventListener('click', () => setOpen(toggle.getAttribute('aria-expanded') !== 'true'));
  scrim.addEventListener('click', () => setOpen(false));
  links.addEventListener('click', (e) => { if (e.target.closest('a')) setOpen(false); }); // ancoră aleasă: închidem
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') setOpen(false, { focusToggle: true });
  });
  // Trecut pe desktop cu meniul deschis: îl închidem ca să nu rămână fundalul estompat
  window.matchMedia('(min-width: 64em)').addEventListener('change', () => setOpen(false));
}

/** Marchează cu aria-current legătura secțiunii aflate în mijlocul ecranului. */
function setupScrollSpy(links) {
  const anchors = [...links.querySelectorAll('a[href^="#"]')];
  const map = new Map(anchors.map((a) => [a.getAttribute('href').slice(1), a]));
  const sections = [...map.keys()].map((id) => document.getElementById(id)).filter(Boolean);

  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      anchors.forEach((a) => a.removeAttribute('aria-current'));
      map.get(e.target.id)?.setAttribute('aria-current', 'true');
    }
  }, { rootMargin: '-45% 0px -50% 0px' }); // o bandă îngustă la mijlocul ecranului
  sections.forEach((s) => io.observe(s));
}

/** Culoarea pastilei după secțiunea de sub ea + bara de progres; un singur rAF pe cadru. */
function setupScrollEffects(header) {
  const bar = document.querySelector('.progress__bar');
  const darkSections = [...document.querySelectorAll('.section--navy, .hero')];
  let ticking = false;

  const update = () => {
    ticking = false;
    const probe = header.getBoundingClientRect().bottom - 8; // linia de sub pastilă
    const overDark = darkSections.some((s) => {
      const r = s.getBoundingClientRect();
      return r.top <= probe && r.bottom >= probe;
    });
    header.classList.toggle('is-light', !overDark);

    if (bar) {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      bar.style.setProperty('--read', max > 0 ? (window.scrollY / max).toFixed(4) : '0');
    }
  };

  const onScroll = () => {
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
  update();
}
