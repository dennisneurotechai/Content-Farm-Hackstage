// Handlerul jobului edit.apply (D1b), pus de trigger-ul din migrarea 6 la fiecare rând nou în edits:
// textul de editare → overrides (regulile din montage/src/edits.ts, apoi Claude pentru restul, dacă există cheia)
// → montage.render pe o variantă nouă a aceluiași script → edits.result_clip_id. Ce cere generare nouă
// rămâne edits.status = 'needs_generation' (îl preia pipeline/). Costul e doar al lui Claude, dacă a fost întrebat.
import { planEdit } from '../../../montage/src/edits.ts';
import { parseOverrides } from '../../../montage/src/variants.ts';
import { VARIANT_LETTERS } from '../constants.js';
import type { EditStore } from '../edit-store.js';
import type { EditInterpreter } from '../edit-claude.js';
import type { MontageStore } from '../montage-store.js';
import type { Handler } from '../types.js';
import { montageRender, type RenderOptions } from './montage-render.js';

export interface EditDeps { edits: EditStore; montage: MontageStore; tmpDir: string; claude?: EditInterpreter; render?: RenderOptions }

/** Prima literă de variantă nefolosită pe script. */
export function nextVariant(used: string[]): string {
  const v = [...VARIANT_LETTERS].find((l) => !used.includes(l));
  if (!v) throw new Error('scriptul are deja toate variantele A–Z');
  return v;
}

export function editApply(d: EditDeps): Handler {
  const render = montageRender(d.montage, d.tmpDir, d.render);       // aceleași analize, efecte și card ca montage.render
  return async (job) => {
    const editId = job.input.edit_id as string | undefined;
    if (!editId) throw new Error('edit.apply: lipsește edit_id');
    const edit = await d.edits.getEdit(editId);
    await d.edits.updateEdit(editId, { status: 'running', error: null });
    try {
      const clip = await d.edits.getClip(edit.clip_id);
      const sb = await d.montage.getStoryboard(clip.script_id);
      const prev = parseOverrides(clip.timeline?.overrides);              // varianta nouă pornește de la cea editată
      let plan = planEdit(edit.prompt, sb, prev);
      let note = plan.understood.join(', '), cost = 0;
      // ce nu acoperă regulile: Claude (cu cheie); fără cheie, editarea se oprește cu un mesaj clar
      if (plan.unknown) {
        if (!d.claude) throw new Error(`nu am înțeles „${edit.prompt}” fără Claude (lipsește ANTHROPIC_API_KEY pe lab)`);
        const c = await d.claude(edit.prompt, sb, plan.overrides);
        plan = { ...plan, overrides: c.overrides, needs_generation: c.needs_generation };
        note = [note, c.note].filter(Boolean).join('; '); cost = c.cost_usd;
      }
      if (plan.needs_generation) {
        await d.edits.updateEdit(editId, { status: 'needs_generation', note: note || 'cere imagini, video sau voce noi' });
        return { output: { edit_id: editId, needs_generation: true }, costUsd: cost };
      }
      const overrides = parseOverrides(plan.overrides);                   // aceeași verificare ca la montage.render
      const variant = nextVariant(await d.edits.listVariants(clip.script_id));
      const r = await render({ ...job, id: `${job.id}-render`, type: 'montage.render', input: { script_id: clip.script_id, variant, overrides } });
      const resultClip = (r.output as { clip_id: string }).clip_id;
      await d.edits.updateEdit(editId, { status: 'done', overrides, note, result_clip_id: resultClip });
      return { output: { edit_id: editId, variant, clip_id: resultClip, overrides, note }, costUsd: cost };
    } catch (e) {
      await d.edits.updateEdit(editId, { status: 'failed', error: (e as Error).message });
      throw e;
    }
  };
}
