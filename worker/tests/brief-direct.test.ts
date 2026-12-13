// Testele regizorului (handlers/brief-direct.ts, brief-store.ts): fișierul salvat are datele omului și interpretarea,
// calea e briefs/<id>/regie.json, costul trece mai departe; fără brief_id jobul pică; mesajul regizorului are stilurile bifate,
// manualul de stil și imaginile de referință (cel mult DIRECTION.maxRefImages). Fără apeluri reale la Claude.
import { describe, expect, it } from 'vitest';
import { briefDirect } from '../src/handlers/brief-direct.js';
import { directionPath, type BriefInput, type BriefStore } from '../src/brief-store.js';
import { DIRECTION } from '../src/constants.js';
import { DIRECTION_SCHEMA, checkDirection, directorRequest } from '../src/brief-claude.js';
import type { Job } from '../src/types.js';

const brief: BriefInput = { id: 'b1', subject: 'Selly anunță piesa nouă dintr-un lift blocat', goal: 'other', goal_note: 'creștem urmăritorii',
  ticket_url: null, language: 'ro', format: 'dialogue', cast: [{ name: 'Selly', kind: 'artist', role: 'el însuși', role_reference: 'ironic', presence: 'all' }],
  edit_styles: [{ id: 'cut_on_beat', family: 'ritm', label: 'Tăieturi pe beat', description: 'Tăietura cade pe bătaia muzicii' }],
  style_manual: [{ source: 'beach', label: 'Beach, Please!', handle: 'beachplease', reels: 10, profile: { cut_avg_s: 1.2 } }],
  refs: [{ name: 'bilet.png', note: 'biletul pe ecran la final', type: 'image/png', url: 'https://x/media/briefs/refs/bilet.png' },
    { name: 'regulament.pdf', note: 'doar context', type: 'application/pdf', url: 'https://x/media/briefs/refs/r.pdf' }],
  props: [{ name: 'Biletul Beach, Please!', description: 'bilet fizic', aliases: ['bilet'], url: 'https://x/media/props/bilet.jpg' }] };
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
  it('directorRequest: stilurile, manualul și doar imaginile ca blocuri image', () => {
    const { input, content } = directorRequest(brief);
    expect(input.stiluri_bifate.map((x) => x.id)).toEqual(['cut_on_beat']);
    expect(input.manual_de_stil[0].source).toBe('beach');
    expect(input.referinte).toHaveLength(2);                                     // amândouă în listă
    const imgs = content.filter((b) => b.type === 'image');
    expect(imgs).toHaveLength(2);                                                // imaginea de referință și poza recuzitei; PDF-ul nu
    expect(input.recuzita[0].nume).toBe('Biletul Beach, Please!');
    expect(content.at(-1)?.type).toBe('text');                                   // brief-ul JSON e ultimul
  });
  it('directorRequest: cel mult maxRefImages imagini', () => {
    const many = { ...brief, props: [], refs: Array.from({ length: DIRECTION.maxRefImages + 3 }, (_, i) => ({ name: `r${i}.jpg`, note: '', type: 'image/jpeg', url: `https://x/${i}` })) };
    expect(directorRequest(many).content.filter((b) => b.type === 'image')).toHaveLength(DIRECTION.maxRefImages);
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
