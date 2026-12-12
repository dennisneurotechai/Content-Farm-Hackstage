// Teste pentru regulile de editare prin text (src/edits.ts): ce se rezolvă din montaj și ce cere generare nouă.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planEdit } from '../src/edits.ts';
import type { Storyboard } from '../src/timeline.ts';

const sb: Storyboard = { shots: [
  { index: 1, duration_s: 3, on_screen_text: 'Planul' }, { index: 2, duration_s: 4 }, { index: 3, duration_s: 3, dialogue: [{ line: 'Acum.' }] },
  { index: 4, duration_s: 5 }, { index: 5, duration_s: 3, cut_in: { type: 'smash' } }, { index: 6, duration_s: 2 },
] };

test('fără muzică, fără subtitrări (și fără diacritice)', () => {
  const e = planEdit('Fara muzică și fără subtitrari, te rog', sb);
  assert.deepEqual(e.overrides, { music: null, subtitles: false });
  assert.deepEqual(e.understood, ['fără muzică', 'fără subtitrări']);
  assert.equal(e.unknown, false); assert.equal(e.needs_generation, false);
});

test('mai scurt: scoate cadrele lungi din mijloc fără replici și fără smash, până la 75%', () => {
  const e = planEdit('mai scurt', sb);
  assert.deepEqual(e.overrides.shot_order, [1, 2, 3, 5, 6]);   // 20 s → 15 s: pleacă cadrul 4 (5 s)
});

test('alt hook: smash-ul trece primul; se cumulează peste overrides-urile vechi', () => {
  const e = planEdit('alt hook', sb, { music: null });
  assert.deepEqual(e.overrides, { music: null, shot_order: [5, 1, 2, 3, 4, 6] });
});

test('fără text pe ecran: toate cadrele cu text gol', () => {
  assert.deepEqual(planEdit('fără text pe ecran', sb).overrides.on_screen_text, { 1: '', 2: '', 3: '', 4: '', 5: '', 6: '' });
});

test('cereri de generare nouă: needs_generation', () => {
  for (const t of ['refă cadrul 3', 'alt personaj', 'schimbă vocea', 'adaugă un cadru cu plaja'])
    assert.equal(planEdit(t, sb).needs_generation, true, t);
});

test('cerere neacoperită de reguli: unknown (merge la Claude)', () => {
  const e = planEdit('pune textul mai mare și mai galben', sb);
  assert.equal(e.unknown, true); assert.deepEqual(e.understood, []);
});
