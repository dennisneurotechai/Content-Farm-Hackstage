// Claude pentru editările prin text pe care regulile din montage/src/edits.ts nu le acoperă (D1b).
// Primește textul omului, cadrele storyboard-ului și overrides-urile actuale; întoarce overrides noi
// (formatul din docs/02-plan.md) sau needs_generation, cu ieșire structurată (JSON schema). Folosit de handlers/edit-apply.ts.
import Anthropic from '@anthropic-ai/sdk';
import { EDIT_CLAUDE } from './constants.js';
import type { Storyboard } from '../../montage/src/timeline.ts';
import type { VariantOverrides } from '../../montage/src/variants.ts';

/** Răspunsul lui Claude: overrides-urile complete ale variantei noi și o notă scurtă pentru om. */
export interface ClaudeEdit { overrides: VariantOverrides; needs_generation: boolean; note: string; cost_usd: number }
export type EditInterpreter = (prompt: string, sb: Storyboard, prev: VariantOverrides) => Promise<ClaudeEdit>;

/** Schema răspunsului (structured outputs): doar câmpurile pe care montajul le știe aplica. */
const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['needs_generation', 'note', 'shot_order', 'hook_text', 'on_screen_text', 'subtitles', 'music_off'],
  properties: {
    needs_generation: { type: 'boolean', description: 'true dacă cererea cere imagini, video sau voce noi (nu se poate din montaj)' },
    note: { type: 'string', description: 'ce schimbi, o propoziție în română' },
    shot_order: { type: ['array', 'null'], items: { type: 'integer' }, description: 'ordinea cadrelor (index); null = neschimbată' },
    hook_text: { type: ['string', 'null'], description: 'textul de pe ecran al primului cadru; null = neschimbat' },
    on_screen_text: { type: ['array', 'null'], description: 'textul pe cadru; "" = fără; null = neschimbat',
      items: { type: 'object', additionalProperties: false, required: ['shot', 'text'], properties: { shot: { type: 'integer' }, text: { type: 'string' } } } },
    subtitles: { type: ['boolean', 'null'], description: 'false = fără subtitrări; null = neschimbat' },
    music_off: { type: ['boolean', 'null'], description: 'true = fără muzică; null = neschimbat' },
  },
} as const;

const SYSTEM = `Ești editorul de montaj al unui sistem care face clipuri verticale scurte. Primești cererea omului în română,
cadrele clipului și ce s-a schimbat deja. Poți schimba DOAR din montaj: ordinea cadrelor (și scoaterea unora), textul de pe ecran,
subtitrările, muzica pornită sau oprită. Orice cerere de imagine, video, personaj, decor sau voce nouă înseamnă needs_generation = true.
Păstrează ce nu se cere. Răspunde doar cu obiectul cerut.`;

/** Interpretul pe Claude (claude-opus-5-5, efort low); costul se calculează din tokeni. */
export function claudeInterpreter(apiKey: string): EditInterpreter {
  const client = new Anthropic({ apiKey });
  return async (prompt, sb, prev) => {
    const shots = sb.shots.map((s) => ({ index: s.index, duration_s: s.duration_s, cut_in: s.cut_in?.type,
      on_screen_text: s.on_screen_text ?? '', dialogue: (s.dialogue ?? []).map((d) => d.line) }));
    const res = await client.messages.create({
      model: EDIT_CLAUDE.model, max_tokens: EDIT_CLAUDE.maxTokens, system: SYSTEM,
      output_config: { effort: EDIT_CLAUDE.effort, format: { type: 'json_schema', schema: SCHEMA } },
      messages: [{ role: 'user', content: JSON.stringify({ cerere: prompt, cadre: shots, schimbari_existente: prev }) }],
    });
    if (res.stop_reason === 'refusal') throw new Error('Claude a refuzat cererea de editare');
    const text = res.content.find((b) => b.type === 'text');
    if (!text || text.type !== 'text') throw new Error('Claude nu a întors răspunsul');
    const r = JSON.parse(text.text) as { needs_generation: boolean; note: string; shot_order: number[] | null; hook_text: string | null;
      on_screen_text: { shot: number; text: string }[] | null; subtitles: boolean | null; music_off: boolean | null };
    const ov: VariantOverrides = { ...prev };
    if (r.shot_order?.length) ov.shot_order = r.shot_order;
    if (r.hook_text !== null) ov.hook_text = r.hook_text;
    if (r.on_screen_text) ov.on_screen_text = { ...(ov.on_screen_text ?? {}), ...Object.fromEntries(r.on_screen_text.map((x) => [String(x.shot), x.text])) };
    if (r.subtitles !== null) ov.subtitles = r.subtitles;
    if (r.music_off) ov.music = null;
    const cost = (res.usage.input_tokens * EDIT_CLAUDE.usdPerMTokIn + res.usage.output_tokens * EDIT_CLAUDE.usdPerMTokOut) / 1e6;
    return { overrides: ov, needs_generation: r.needs_generation, note: r.note, cost_usd: Math.round(cost * 1e4) / 1e4 };
  };
}
