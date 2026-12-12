// Clasificarea radarului viral cu Claude (docs/14-editing-clipping.md, secțiunea 2.3): pentru clipurile cu cel mai mare scor,
// din descriere, sunet, cifre și de unde vin (RO / internațional), Claude spune dacă e personaj (ține de om), format (structura
// se poate refolosi) sau trend (același sunet sau aceeași structură la mai mulți creatori), plus rețeta pe secunde.
// Fără cadre video încă (timpul), doar text și cifre. Folosit de handlers/trends-scan.ts.
// Tot aici, filtrul de relevanță (Cristian, 12 dec 23:45): clipurile care nu țin de categoriile bifate (știri, politică, tutoriale) ies cu relevant=false.
import Anthropic from '@anthropic-ai/sdk';
import { TREND_CLAUDE } from './constants.js';
import type { ScoredVideo } from './trends.js';

export interface TrendClass { url: string; class: 'personaj' | 'format' | 'trend'; recipe: string; hook_type: string; reuse: string; relevant: boolean }
/** categories: etichetele categoriilor bifate, ca filtru de relevanță (gol = fără filtru). */
export type TrendClassifier = (videos: ScoredVideo[], categories?: string[]) => Promise<{ classes: TrendClass[]; cost_usd: number }>;

const SCHEMA = {
  type: 'object', additionalProperties: false, required: ['items'],
  properties: { items: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['url', 'class', 'recipe', 'hook_type', 'reuse', 'relevant'],
    properties: {
      url: { type: 'string' },
      class: { type: 'string', enum: ['personaj', 'format', 'trend'] },
      recipe: { type: 'string', description: 'structura pe secunde: hook 0–2 s, corpul, payoff-ul; plus sunetul și editarea' },
      hook_type: { type: 'string', description: 'tipul hook-ului: întrebare, afirmație șocantă, POV, listă, reacție, tutorial, provocare etc.' },
      reuse: { type: 'string', description: 'cum îl folosim pentru un artist Global Records sau pentru clipurile din emisiunea lui Selly; gol la personaj' },
      relevant: { type: 'boolean', description: 'true doar dacă ține de categoriile primite (muzică, divertisment, vedete, emisiuni, comedie, festivaluri); false la știri, politică, accidente, tutoriale, educație, reclame' },
    } } } },
} as const;

const SYSTEM = `Ești analistul de trenduri al unei agenții care face clipuri scurte pentru artiști români. Primești clipuri TikTok cu cifrele lor.
Pentru fiecare spui:
- personaj: autorul are mereu cifre mari, clipul merge prin om, nu prin structură (îl notăm, nu îl propunem);
- format: un cont obișnuit care a depășit mult urmăritorii sau mediana lui; structura și hook-ul se pot refolosi;
- trend: același sunet, aceeași structură sau aceeași provocare apare la mai mulți creatori din listă, în aceeași săptămână.
relevant: agenția face doar muzică și divertisment pentru artiști. Marchezi relevant=false orice nu ține de categoriile primite: știri, politică, accidente, război, tutoriale, lecții, educație, sănătate, reclame, conținut religios sau patriotic de ocazie, podcasturi străine fără legătură cu muzica sau vedetele. Tot relevant=false: clipuri în altă limbă decât româna sau engleza, edituri de fani și desene cu mascote ale unor artiști străini necunoscuți în România, conținut pentru copii. Publicul e cel din România: un trend contează doar dacă un artist român l-ar putea folosi mâine.
Rețeta e concretă și scurtă, pe secunde. Scrii în română corectă, cu toate diacriticele (ă, â, î, ș, ț), fără emoji. Nu inventa ce nu reiese din date.`;

export function claudeTrendClassifier(apiKey: string): TrendClassifier {
  const client = new Anthropic({ apiKey });
  return async (videos, categories = []) => {
    const data = videos.map((v) => ({ url: v.url, autor: v.account, regiune: v.region ?? 'RO', sursa: v.source, descriere: v.description.slice(0, 300),
      sunet: v.sound, durata_s: v.duration_s, ore_de_la_postare: v.age_h, vizualizari: v.views, vizualizari_pe_ora: v.views_per_hour,
      fata_de_normal: v.outperformance, urmaritori: v.followers, implicare: v.engagement_rate, distribuiri_salvari: v.share_rate }));
    const res = await client.messages.create({
      model: TREND_CLAUDE.model, max_tokens: TREND_CLAUDE.maxTokens, system: SYSTEM,
      output_config: { effort: TREND_CLAUDE.effort, format: { type: 'json_schema', schema: SCHEMA } },
      messages: [{ role: 'user', content: JSON.stringify({ categorii: categories, clipuri: data }) }],
    });
    if (res.stop_reason === 'refusal') throw new Error('Claude a refuzat clasificarea');
    const text = res.content.find((b) => b.type === 'text');
    if (!text || text.type !== 'text') throw new Error('Claude nu a întors clasificarea');
    const cost = (res.usage.input_tokens * TREND_CLAUDE.usdPerMTokIn + res.usage.output_tokens * TREND_CLAUDE.usdPerMTokOut) / 1e6;
    return { classes: (JSON.parse(text.text) as { items: TrendClass[] }).items, cost_usd: Math.round(cost * 1e4) / 1e4 };
  };
}
