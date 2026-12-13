// Regizorul (brief.direct): Claude în rolul unui regizor și scenarist cu experiență foarte mare, care citește brief-ul omului
// și îl interpretează într-un plan de regie pentru un clip vertical scurt. Schema e prea mare pentru ieșirea structurată strictă
// („compiled grammar is too large”), deci o primește în instrucțiuni, iar răspunsul e verificat aici (checkDirection).
// Primește și stilurile de editare bifate, manualul de stil al surselor (Selly, Nibiru, Beach, Please!) și referințele urcate;
// imaginile de referință le vede direct (bloc image cu URL). Folosit de handlers/brief-direct.ts; cheile JSON-ului: docs/18-regizor.md.
import Anthropic from '@anthropic-ai/sdk';
import { DIRECT_CLAUDE, DIRECTION } from './constants.js';
import type { BriefInput } from './brief-store.js';

export interface Direction { direction: Record<string, unknown>; cost_usd: number; model: string }
export type Director = (brief: BriefInput) => Promise<Direction>;

// Ajutoare pentru schemă: obiect strict (toate cheile obligatorii, nimic în plus), text, listă de texte
const S = { type: 'string' } as const;
const list = (items: object) => ({ type: 'array', items });
const obj = (props: Record<string, object>) => ({ type: 'object', additionalProperties: false, required: Object.keys(props), properties: props });

/** Schema planului de regie (versiunea DIRECTION.version). */
export const DIRECTION_SCHEMA = obj({
  title: S,                                                              // titlul de lucru al clipului
  logline: S,                                                            // povestea într-o frază
  interpretation: obj({ what_the_brief_really_asks: S, goal: S, audience: S, success_metric: S }),
  creative_concept: obj({ premise: S, genre: S, tone: S, emotional_arc: S, why_it_works: S }),
  format: obj({ platform: S, aspect_ratio: S, duration_s: { type: 'integer' }, language: S, narration: S }),
  hook: obj({ first_2s: S, on_screen_text: S, sound: S }),
  beats: list(obj({
    order: { type: 'integer' }, time: S, purpose: S, action: S,
    dialogue_or_vo: S, on_screen_text: S,
    shot: obj({ size: S, angle: S, lens: S, movement: S, light: S }),
    sound: S, transition_out: S,
    props: list(S),                                                      // obiectele de recuzită vizibile în bătaie (numele din recuzita)
  })),
  characters: list(obj({ name: S, role: S, presence: S, performance_direction: S, wardrobe_and_look: S, arc: S })),
  visual_language: obj({ palette: S, lighting: S, camera: S, lenses: S, texture: S, locations: S }),
  sound_design: obj({ music_direction: S, music_drop: S, sfx: list(S), voice_direction: S }),
  editing: obj({ pace: S, cut_style: S, transitions: S, subtitles: S,
    style_dose: { type: 'string', enum: ['full', 'light', 'none'] },   // cât din stil aplică: tot, doar subtitrări/culoare/final, deloc
    styles_applied: list(S),                                           // id-urile din edit_patterns pe care le aplică efectiv
    style_reason: S }),                                                // de ce a dozat așa, pe povestea asta
  references_use: list(obj({ name: S, how: S })),                      // unde și cum intră fiecare referință în clip
  call_to_action: obj({ text: S, placement: S, url: { type: ['string', 'null'] } }),
  caption: obj({ text: S, hashtags: list(S) }),
  compliance: list(S),                                                   // regulile respectate (acord, etichetă AI, muzică)
  risks: list(S),                                                        // ce poate ieși prost și cum se previne
  open_questions: list(S),                                               // ce ar întreba regizorul omul, dacă lipsește ceva
});

const SYSTEM = `Ești un regizor și scenarist cu experiență extrem de mare: zeci de ani de reclame, videoclipuri muzicale și
conținut viral scurt pentru TikTok și Instagram Reels, pentru artiști mari de pe piața românească și internațională.
Primești brief-ul scris de un om (ideea, scopul, limba, distribuția) și îl interpretezi ca pe un brief adevărat de producție:
înțelegi ce cere de fapt, alegi conceptul cel mai puternic, scrii structura pe bătăi cu cadrele și direcția pentru actori.

Reguli de meserie:
- Clip vertical 9:16, de regulă 15–45 de secunde; cârligul în primele 2 secunde, fără introduceri.
- Fiecare bătaie are un scop clar; regula de 180° și 30° între cadre; ritmul crește spre final.
- Scopul dictează finalul: lansare de piesă = piesa și artistul în centru; vânzare de bilete = urgență și linkul de bilet;
  alt scop = cel descris de om, luat literal.
- Personajele din distribuție se folosesc cu rolul și cât apar ("all" = în toate cadrele, "occasional", "once").
  Referința de rol e doar internă: o folosești ca direcție de joc, dar nu o scrii niciodată în replici, text pe ecran sau descriere.
- Reguli de producție obligatorii: fețe și voci reale doar ale artiștilor Global Records, cu acord; orice altă persoană e fictivă;
  tot conținutul AI se etichetează; muzica, logo-urile și numele doar din materialele oficiale; fără branduri sau opere protejate.
- Descrierile tale sunt în română. Replicile, textul de pe ecran, îndemnul și descrierea postării sunt în limba clipului.
- Fii concret și filmabil: obiective, mișcări, lumină, acțiuni. Fără generalități.

Stilul de editare (manual_de_stil + stiluri_bifate):
- manual_de_stil are profilul de editare măsurat din reel-urile reale ale fiecărei surse: ritmul (cadrul mediu, tăieturi pe beat),
  trecerile, sunetul și subtitrările, începutul și finalul. Nu schimbă cum se generează cadrele; e manualul tău de montaj.
- stiluri_bifate sunt patternurile alese de om. Dacă lista e goală, alegi tu din manual, după sursa cea mai apropiată de brief.
- Dozezi stilul după poveste, ca un editor adevărat:
  * clip de hype, anunț de festival, vânzare de bilete, lansare cu energie: style_dose "full", aplici stilul întreg (tăieturi pe beat,
    zoom-uri, efecte, sfx pe tăieturi);
  * poveste, moment emoțional, confesiune: style_dose "light", păstrezi doar subtitrările, culoarea și finalul; restul e calm;
  * "none" doar dacă stilul ar strica explicit clipul.
  Un pattern bifat pe care nu-l aplici (din cauza dozei) nu intră în styles_applied; explici în style_reason.
- Trecerile din beats[].transition_out folosesc aceleași nume ca în manual (cut sec, zoom-in, whip pan, flash…).

Referințele (referinte): materiale urcate de om, de exemplu un bilet, un afiș, un logo, un loc. Le vezi ca imagini.
Le folosești concret în clip (un cadru, un insert, textul de pe ecran, finalul) și spui unde în references_use; nu inventa ce nu se vede.

Recuzita (recuzita): obiecte reale cu poza lor, pe care cadrele le reproduc exact. În beats[].props treci numele obiectelor vizibile
în fiecare bătaie (exact numele din recuzita); un obiect care nu servește povestea nu apare.
Răspunde DOAR cu un obiect JSON valid (fără text înainte sau după, fără blocuri de cod), cu exact cheile din schema următoare;
toate cheile sunt obligatorii, „url” poate fi null:
${JSON.stringify(DIRECTION_SCHEMA)}`;

/** Scoate obiectul JSON din răspuns (tolerează un bloc de cod) și verifică recursiv cheile obligatorii din schemă. */
export function checkDirection(raw: string): Record<string, unknown> {
  const t = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const data = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)) as Record<string, unknown>;
  const walk = (schema: Record<string, unknown>, v: unknown, at: string): void => {
    if (schema.type === 'object') {
      if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error(`planul de regie: ${at || 'rădăcina'} nu e obiect`);
      for (const k of schema.required as string[]) {
        if (!(k in (v as object))) throw new Error(`planul de regie: lipsește ${at ? at + '.' : ''}${k}`);
        walk((schema.properties as Record<string, Record<string, unknown>>)[k], (v as Record<string, unknown>)[k], at ? `${at}.${k}` : k);
      }
    } else if (schema.type === 'array') {
      if (!Array.isArray(v)) throw new Error(`planul de regie: ${at} nu e listă`);
      v.forEach((x, i) => walk(schema.items as Record<string, unknown>, x, `${at}[${i}]`));
    }
  };
  walk(DIRECTION_SCHEMA as unknown as Record<string, unknown>, data, '');
  return data;
}

/** Mesajul pentru regizor: imaginile de referință (cu nota lor) și brief-ul ca JSON, cu stilurile și manualul. Pur, testat. */
export function directorRequest(brief: BriefInput) {
  const goal = { song: 'lansare de piesă', tickets: 'vânzare de bilete', other: `alt scop: ${brief.goal_note ?? ''}` }[brief.goal];
  const input = { idee: brief.subject, scop: goal, link_bilet: brief.ticket_url, limba: brief.language,
    format_naratie: brief.format === 'voiceover' ? 'voce din off' : 'dialog', distributie: brief.cast,
    stiluri_bifate: brief.edit_styles, manual_de_stil: brief.style_manual,
    referinte: brief.refs.map((r) => ({ nume: r.name, ce_folosim: r.note, tip: r.type })),
    recuzita: brief.props.map((p) => ({ nume: p.name, descriere: p.description, alte_nume: p.aliases })) };
  // Imaginile de referință, ca blocuri image cu URL (cel mult DIRECTION.maxRefImages); restul rămân doar în listă
  const images = brief.refs.filter((r) => r.type.startsWith('image/')).slice(0, DIRECTION.maxRefImages)
    .flatMap((r) => [{ type: 'text' as const, text: `Referința „${r.name}”: ${r.note || 'fără notă'}` }, { type: 'image' as const, source: { type: 'url' as const, url: r.url } }]);
  // Pozele recuzitei, la fel (cel mult DIRECTION.maxPropImages)
  const propImages = brief.props.slice(0, DIRECTION.maxPropImages)
    .flatMap((p) => [{ type: 'text' as const, text: `Recuzita „${p.name}”: ${p.description || 'fără descriere'}` }, { type: 'image' as const, source: { type: 'url' as const, url: p.url } }]);
  return { input, content: [...images, ...propImages, { type: 'text' as const, text: JSON.stringify(input) }] };
}

/** Regizorul pe Claude (DIRECT_CLAUDE); costul se calculează din tokeni. */
export function claudeDirector(apiKey: string): Director {
  const client = new Anthropic({ apiKey });
  return async (brief) => {
    const { content } = directorRequest(brief)
    // Streaming: cu manualul de stil, recuzita și gândirea, ieșirea poate fi lungă; finalMessage() adună tot răspunsul
    const res = await client.messages.stream({
      model: DIRECT_CLAUDE.model, max_tokens: DIRECT_CLAUDE.maxTokens, system: SYSTEM,
      output_config: { effort: DIRECT_CLAUDE.effort },
      messages: [{ role: 'user', content }],
    }).finalMessage();
    if (res.stop_reason === 'refusal') throw new Error('Claude a refuzat brief-ul');
    if (res.stop_reason === 'max_tokens') throw new Error('planul de regie a depășit limita de tokeni');
    const text = res.content.find((b) => b.type === 'text');
    if (!text || text.type !== 'text') throw new Error('Claude nu a întors planul de regie');
    const cost = (res.usage.input_tokens * DIRECT_CLAUDE.usdPerMTokIn + res.usage.output_tokens * DIRECT_CLAUDE.usdPerMTokOut) / 1e6;
    return { direction: checkDirection(text.text), cost_usd: Math.round(cost * 1e4) / 1e4, model: DIRECT_CLAUDE.model };
  };
}
