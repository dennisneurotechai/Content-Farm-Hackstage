// Testele regizorului (handlers/brief-direct.ts, brief-store.ts): fișierul salvat are datele omului și interpretarea,
// calea e briefs/<id>/regie.json, costul trece mai departe; fără brief_id jobul pică. Fără apeluri reale la Claude.
import { describe, expect, it } from 'vitest';
import { briefDirect } from '../src/handlers/brief-direct.js';
import { directionPath, type BriefInput, type BriefStore } from '../src/brief-store.js';
import { DIRECTION } from '../src/constants.js';
import { DIRECTION_SCHEMA, checkDirection } from '../src/brief-claude.js';
import type { Job } from '../src/types.js';

const brief: BriefInput = { id: 'b1', subject: 'Selly anunță piesa nouă dintr-un lift blocat', goal: 'other', goal_note: 'creștem urmăritorii',
  ticket_url: null, language: 'ro', format: 'dialogue', cast: [{ name: 'Selly', kind: 'artist', role: 'el însuși', role_reference: 'ironic', presence: 'all' }] };
const job = (input: Record<string, unknown>): Job => ({ id: 'j', type: 'brief.direct', input, status: 'running', provider: 'lab', model: null,
  attempts: 1, max_attempts: 3, script_id: null, clip_id: null, avatar_id: null });

function memStore() {
  const saved: Record<string, unknown> = {};
  const store: BriefStore = { getBrief: async () => brief, saveDirection: async (id, json) => { saved[id] = json; return directionPath(id) } };
  return { store, saved };
}

describe('brief.direct', () => {
  it('salvează datele omului și planul regizorului', async () => {
    const { store, saved } = memStore();
    const r = await briefDirect({ store, director: async () => ({ direction: { title: 'Liftul' }, cost_usd: 0.12, model: 'm' }), now: () => new Date('2026-12-13T00:00:00Z') })(job({ brief_id: 'b1' }));
    expect(r.output).toEqual({ brief_id: 'b1', direction_url: 'briefs/b1/regie.json', title: 'Liftul' });
    expect(r.costUsd).toBe(0.12);
    const f = saved.b1 as { version: number; input: { goal_note: string; cast: unknown[] }; direction: { title: string } };
    expect(f.version).toBe(DIRECTION.version);
    expect(f.input.goal_note).toBe('creștem urmăritorii');
    expect(f.input.cast).toHaveLength(1);
    expect(f.direction.title).toBe('Liftul');
  });
  it('pică fără brief_id', async () => {
    const { store } = memStore();
    await expect(briefDirect({ store, director: async () => { throw new Error('nu') } })(job({}))).rejects.toThrow('brief_id');
  });
  it('checkDirection: acceptă bloc de cod, respinge cheile lipsă', () => {
    // un plan minim complet, construit din schemă (texte goale, liste goale, numere 0)
    const fill = (o: Record<string, unknown>): unknown => o.type === 'object' ? Object.fromEntries(Object.entries(o.properties as object).map(([k, v]) => [k, fill(v)]))
      : o.type === 'array' ? [] : o.type === 'integer' ? 0 : '';
    const ok = fill(DIRECTION_SCHEMA as unknown as Record<string, unknown>) as Record<string, unknown>;
    expect(checkDirection('```json\n' + JSON.stringify(ok) + '\n```').title).toBe('');
    const bad = { ...ok, hook: { first_2s: '' } };
    expect(() => checkDirection(JSON.stringify(bad))).toThrow('hook.on_screen_text');
  });
  it('schema e completă peste tot (toate cheile obligatorii)', () => {
    const walk = (o: Record<string, unknown>): void => {
      if (o.type === 'object') { expect(o.additionalProperties).toBe(false); expect(o.required).toEqual(Object.keys(o.properties as object)) ; Object.values(o.properties as object).forEach((p) => walk(p as Record<string, unknown>)) }
      if (o.type === 'array') walk(o.items as Record<string, unknown>);
    };
    walk(DIRECTION_SCHEMA as unknown as Record<string, unknown>);
  });
});
