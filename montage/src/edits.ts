// Editările prin text care nu cer generare nouă (D1b): textul din edits.prompt → overrides pentru montage.render.
// Regulile de aici sunt pure și acoperă cererile obișnuite („mai scurt”, „fără muzică”, „alt hook”, „fără subtitrări”,
// „fără text”); ce cere imagine, video sau voce nouă se marchează needs_generation (îl preia pipeline/).
// Folosit de worker/src/handlers/edit-apply.ts; ce nu înțeleg regulile ajunge la Claude (tot acolo), dacă există cheia.
import { EDIT_SHORTER_RATIO } from './constants.ts';
import type { Storyboard } from './timeline.ts';
import type { VariantOverrides } from './variants.ts';

/** Ce am înțeles dintr-un text de editare. */
export interface EditPlan {
  overrides: VariantOverrides;
  needs_generation: boolean;       // cere cadre, imagini sau voce noi: nu se rezolvă din montaj
  understood: string[];            // ce reguli s-au aplicat, pentru notă și pentru om
  unknown: boolean;                // textul are cereri pe care regulile nu le acoperă
}

/** Textul fără diacritice și cu litere mici, ca regulile să prindă și scrisul fără diacritice. */
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[șş]/g, 's').replace(/[țţ]/g, 't');

/** Cereri care au nevoie de generare nouă (pipeline/). */
const GENERATION = /\b(alt|alta|alte|nou|noua)\s+(cadru|cadre|imagine|imagini|personaj|decor|voce|actor|video|scena)|\b(refa|regenereaza|genereaza|adauga\s+(un\s+)?cadru|schimba\s+(personajul|decorul|vocea|fata|hainele|imaginea))/;

/** Ordinea curentă a cadrelor (overrides-urile vechi sau storyboard-ul). */
function currentOrder(sb: Storyboard, prev: VariantOverrides): number[] {
  return prev.shot_order ?? sb.order ?? [...sb.shots].sort((a, b) => a.index - b.index).map((s) => s.index);
}

/** „Mai scurt”: scoate cadrele din mijloc fără replici și fără smash, cele mai lungi întâi, până la EDIT_SHORTER_RATIO din durată. */
function shorter(sb: Storyboard, order: number[]): number[] {
  const dur = (i: number) => sb.shots.find((s) => s.index === i)?.duration_s ?? 3;
  const total = order.reduce((t, i) => t + dur(i), 0);
  const keep = [...order];
  const removable = order.slice(1, -1).filter((i) => {
    const s = sb.shots.find((x) => x.index === i);
    return !(s?.dialogue ?? []).length && s?.cut_in?.type !== 'smash';
  }).sort((a, b) => dur(b) - dur(a));
  let t = total;
  for (const i of removable) {
    if (t <= total * EDIT_SHORTER_RATIO || keep.length <= 2) break;
    keep.splice(keep.indexOf(i), 1); t -= dur(i);
  }
  // fără cadre de scos: taie ultimul cadru din mijloc (mai bine mai scurt decât nimic)
  if (keep.length === order.length && order.length > 2) keep.splice(keep.length - 2, 1);
  return keep;
}

/** „Alt hook”: cel mai puternic cadru (primul smash, altfel al doilea) trece primul. */
function otherHook(sb: Storyboard, order: number[]): number[] {
  const smash = order.find((i) => sb.shots.find((s) => s.index === i)?.cut_in?.type === 'smash' && i !== order[0]);
  const first = smash ?? order[1];
  return first === undefined ? order : [first, ...order.filter((i) => i !== first)];
}

/** Regulile: textul → overrides (cumulate peste cele ale clipului de pornire). */
export function planEdit(prompt: string, sb: Storyboard, prev: VariantOverrides = {}): EditPlan {
  const p = norm(prompt);
  const ov: VariantOverrides = { ...prev };
  const understood: string[] = [];
  const needs_generation = GENERATION.test(p);
  let rest = p;
  const rule = (re: RegExp, name: string, apply: () => void) => {
    if (!re.test(p)) return;
    apply(); understood.push(name); rest = rest.replace(new RegExp(re.source, 'g'), ' ');
  };
  rule(/fara\s+muzica|scoate\s+muzica|fara\s+sunet\s+de\s+fundal/, 'fără muzică', () => { ov.music = null; });
  rule(/fara\s+subtitr\w*|scoate\s+subtitr\w*/, 'fără subtitrări', () => { ov.subtitles = false; });
  rule(/fara\s+text(\s+pe\s+ecran)?|scoate\s+textul/, 'fără text pe ecran', () => {
    ov.on_screen_text = Object.fromEntries(sb.shots.map((s) => [String(s.index), ''])); delete ov.hook_text;
  });
  rule(/mai\s+scurt\w*|scurteaza|taie\s+din\s+el|mai\s+rapid/, 'mai scurt', () => { ov.shot_order = shorter(sb, currentOrder(sb, ov)); });
  rule(/alt\s+hook|alt\s+inceput|alta\s+deschidere|incepe\s+(altfel|cu\s+altceva)/, 'alt hook', () => { ov.shot_order = otherHook(sb, currentOrder(sb, ov)); });
  // ce rămâne după reguli (fără cuvinte de legătură) e o cerere neacoperită
  const leftover = rest.replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !['vreau', 'sii', 'pls', 'te', 'rog', 'mai', 'putin', 'clip', 'clipul', 'varianta', 'si', 'fa'].includes(w));
  return { overrides: ov, needs_generation, understood, unknown: !needs_generation && leftover.length > 0 };
}
