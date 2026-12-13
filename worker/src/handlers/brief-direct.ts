// Handlerul jobului brief.direct, pus de trigger-ul t_brief_direct la fiecare brief nou (migrarea 20261213020000):
// citește brief-ul cu distribuția, cere planul de regie regizorului (Claude), îl salvează în media/briefs/<id>/regie.json
// împreună cu datele omului și scrie calea în briefs.direction_url. Costul e al lui Claude.
import { DIRECTION } from '../constants.js';
import type { BriefStore } from '../brief-store.js';
import type { Director } from '../brief-claude.js';
import type { Handler } from '../types.js';

export interface DirectDeps { store: BriefStore; director: Director; now?: () => Date }

export function briefDirect(d: DirectDeps): Handler {
  return async (job) => {
    const briefId = job.input.brief_id as string | undefined;
    if (!briefId) throw new Error('brief.direct: lipsește brief_id');
    const brief = await d.store.getBrief(briefId);
    const r = await d.director(brief);
    // Fișierul: versiunea formatului, datele omului (neschimbate) și interpretarea regizorului
    const json = {
      version: DIRECTION.version, brief_id: briefId, generated_at: (d.now?.() ?? new Date()).toISOString(), model: r.model,
      input: { idea: brief.subject, goal: brief.goal, goal_note: brief.goal_note, ticket_url: brief.ticket_url, language: brief.language,
        format: brief.format, cast: brief.cast },
      direction: r.direction,
    };
    const path = await d.store.saveDirection(briefId, json);
    return { output: { brief_id: briefId, direction_url: path, title: r.direction.title ?? null }, costUsd: r.cost_usd };
  };
}
