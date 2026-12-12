// Claude alege momentele bune dintr-o emisiune (K1): primește transcrierea cu timpi și întoarce 5–10 momente de 15–60 s,
// fiecare cu titlu, hook (textul de pe ecran din primele secunde) și textul postării. Ieșire structurată (JSON schema).
// Timpii lui Claude nu sunt de încredere: clip-extract.ts îi potrivește pe cuvinte cu snapMoments. Folosit de handlers/clip-extract.ts.
import Anthropic from '@anthropic-ai/sdk';
import { CLIP_CLAUDE } from './constants.js';
import { CLIPPING } from '../../montage/src/constants.ts';
import type { Moment } from '../../montage/src/clipping.ts';

export type MomentPicker = (transcript: string, opts: { title?: string; count: number; durationS: number; format?: string; avoid?: [number, number][] }) => Promise<{ moments: Moment[]; cost_usd: number }>;

const SCHEMA = {
  type: 'object', additionalProperties: false, required: ['moments'],
  properties: {
    moments: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false, required: ['start_s', 'end_s', 'title', 'hook', 'hooks', 'headline', 'headlines', 'class', 'caption', 'why'],
        properties: {
          start_s: { type: 'number', description: 'începutul, în secunde, din timpii [..] ai transcrierii' },
          end_s: { type: 'number', description: 'sfârșitul, în secunde' },
          title: { type: 'string', description: 'titlul clipului, scurt' },
          hook: { type: 'string', description: 'textul de pe ecran din primele 3 secunde, maxim 6 cuvinte, fără emoji' },
          hooks: { type: 'array', items: { type: 'string' }, description: 'exact 3 hook-uri diferite pentru cele 3 variante (Headline, Signature, Clean): unghiuri diferite (întrebare, afirmația-șoc, miza), fiecare maxim 6 cuvinte; primul = hook' },
          headlines: { type: 'array', items: { type: 'string' }, description: 'exact 3 titluri de sus diferite pentru cele 3 variante Headline, aceleași reguli ca headline (6–12 cuvinte, un *cuvânt-cheie*), unghiuri diferite: citatul cel mai tare, miza, întrebarea; primul = headline' },
          headline: { type: 'string', description: 'titlul de sus pe tot clipul (presetul Headline): cea mai tare afirmație din moment, la persoana celui care o spune sau ca citat, 6–12 cuvinte, exact un cuvânt-cheie între *stele*' },
          class: { type: 'string', enum: ['amuzant', 'tensiune', 'citat', 'revelație', 'reacție'] },
          caption: { type: 'string', description: 'textul postării, 1–2 propoziții, fără hashtag-uri inventate' },
          why: { type: 'string', description: 'de ce prinde: amuzant, tensionat, citat bun, revelație' },
        },
      },
    },
  },
} as const;

const SYSTEM = `Ești editorul de clipuri scurte al unei emisiuni. Din transcrierea cu timpi alegi momentele care merg singure pe TikTok și Reels:
amuzante, tensionate, un citat bun, o revelație, o replică cu final clar. Fiecare moment are între ${CLIPPING.minS} și ${CLIPPING.maxS} de secunde,
începe cu o frază care agață (nu la jumătatea unei idei) și se termină pe o frază încheiată. Momentele nu se suprapun.
Primele 3 secunde decid: momentul începe pe fraza care dă un motiv clar de rămas (o întrebare, o afirmație tare, un conflict),
nu pe salut sau pe context. Momentul are sens de sine stătător și se termină pe un payoff (poanta, răspunsul, reacția).
Tăieturile cad doar între fraze, niciodată în mijlocul unei fraze.
Titlul, hook-ul și headline-ul sunt în limba emisiunii, cu toate diacriticele (ă, â, î, ș, ț), fără emoji, fără clickbait mincinos. Nu inventa ce nu s-a spus.
Titlurile nu pun etichete și nu acuză pe nimeni (fără „prădător”, „mincinos”, „minte”, „a vândut meciuri”) și nu prezintă ca fapt ce e doar o întrebare, o glumă sau rezultatul poligrafului din emisiune: citezi exact sau formulezi ca întrebare deschisă. Oamenii din emisiune sunt reali, iar clipurile se publică.`;

/** Alegătorul pe Claude (claude-opus-5-5); costul din tokeni. */
export function claudeMomentPicker(apiKey: string): MomentPicker {
  const client = new Anthropic({ apiKey });
  return async (transcript, { title, count, durationS, format, avoid }) => {
    const extra = [format ? `Formatul cerut (din radarul de trenduri), urmează-l la alegere, la hook și la headline:\n${format}` : '',
      avoid?.length ? `Nu alege nimic din intervalele deja folosite (secunde): ${avoid.map(([a, b]) => `${a}–${b}`).join(', ')}.` : ''].filter(Boolean).join('\n\n');
    const res = await client.messages.stream({
      model: CLIP_CLAUDE.model, max_tokens: CLIP_CLAUDE.maxTokens, system: SYSTEM,
      thinking: { type: 'adaptive' },
      output_config: { effort: CLIP_CLAUDE.effort, format: { type: 'json_schema', schema: SCHEMA } },
      messages: [{ role: 'user', content: `Emisiunea: ${title ?? 'fără titlu'} (${Math.round(durationS)} s). Alege ${count} momente, cele mai bune primele.${extra ? `\n\n${extra}` : ''}\n\nTranscrierea:\n${transcript}` }],
    }).finalMessage();
    if (res.stop_reason === 'refusal') throw new Error('Claude a refuzat alegerea momentelor');
    const text = res.content.find((b) => b.type === 'text');
    if (!text || text.type !== 'text') throw new Error('Claude nu a întors momentele');
    const cost = (res.usage.input_tokens * CLIP_CLAUDE.usdPerMTokIn + res.usage.output_tokens * CLIP_CLAUDE.usdPerMTokOut) / 1e6;
    return { moments: (JSON.parse(text.text) as { moments: Moment[] }).moments, cost_usd: Math.round(cost * 1e4) / 1e4 };
  };
}
