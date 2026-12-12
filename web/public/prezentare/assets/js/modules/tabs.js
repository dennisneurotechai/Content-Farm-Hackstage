/*
  tabs.js · file accesibile (modelul WAI-ARIA Tabs, activare automată): clic, săgeți stânga/dreapta, Home/End.
  Folosit de: comutatorul Selly/Dizo din compare.js (prin setupTablist); reutilizabil pentru orice role="tablist".
  Atinge: atributele aria-selected, tabindex și hidden ale filelor și panourilor.
*/

/**
 * Leagă un role="tablist": gestionează selecția și tastatura, apoi cheamă onSelect(tab, index).
 * Întoarce funcția select(index), utilă pentru comandă din cod.
 */
export function setupTablist(tablist, onSelect) {
  const tabs = [...tablist.querySelectorAll('[role="tab"]')];

  const select = (i, { focus = false } = {}) => {
    const idx = (i + tabs.length) % tabs.length;
    tabs.forEach((t, k) => {
      const on = k === idx;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1; // doar fila activă e în ordinea Tab (roving tabindex)
    });
    if (focus) tabs[idx].focus();
    onSelect(tabs[idx], idx);
  };

  tabs.forEach((t, i) => t.addEventListener('click', () => select(i)));
  tablist.addEventListener('keydown', (e) => {
    const cur = tabs.indexOf(document.activeElement);
    if (cur < 0) return;
    const keys = { ArrowRight: cur + 1, ArrowLeft: cur - 1, Home: 0, End: tabs.length - 1 };
    if (!(e.key in keys)) return;
    e.preventDefault();
    select(keys[e.key], { focus: true });
  });
  return select;
}
