/*
  structured-data.js · adaugă în <head> datele structurate JSON-LD (Organization, WebSite, SoftwareApplication)
  citite din /prezentare/assets/data/structured-data.json. Stau într-un fișier separat pentru că politica CSP și testele
  proiectului nu admit niciun <script> inline. Doar ce apare în prezentare: fără prețuri, note sau contacte.
  Cerere de rețea: una singură, către același domeniu (connect-src 'self').
*/

// Calea fișierului cu datele structurate (servit de pe domeniu)
const SOURCE = '/prezentare/assets/data/structured-data.json';

/** Citește JSON-ul și îl pune într-un <script type="application/ld+json"> (bloc de date, nu se execută). */
export async function initStructuredData() {
  if (document.querySelector('script[type="application/ld+json"]')) return; // deja prezent
  const res = await fetch(SOURCE, { credentials: 'omit' });
  if (!res.ok) throw new Error(`structured-data: HTTP ${res.status}`);
  const data = await res.json();
  const el = document.createElement('script');
  el.type = 'application/ld+json';
  el.textContent = JSON.stringify(data); // JSON.stringify: conținutul nu poate închide eticheta (datele sunt ale noastre)
  document.head.append(el);
}
