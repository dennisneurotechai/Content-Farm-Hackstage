// Variantele unui clip (M2): același script, cu alt hook, alt text sau alt sunet.
// applyOverrides aplică input.overrides al jobului montage.render peste storyboard, fără să-l modifice.
// Contractul câmpurilor e în docs/02-plan.md; folosit de worker/src/handlers/montage-render.ts.
import type { Storyboard } from './timeline.ts';
import { CLIPPING, type SubtitleStyle } from './constants.ts';

/** Ce poate schimba o variantă. Orice câmp lipsă = ca în storyboard. */
export interface VariantOverrides {
  shot_order?: number[];                        // alt hook: ordinea cadrelor (primul = hook-ul); cadrele omise nu intră
  hook_text?: string;                           // alt hook: textul de pe ecran al primului cadru
  on_screen_text?: Record<string, string>;      // alt text: textul de pe ecran pe cadru ("<shot_index>": "text"; "" = fără)
  subtitles?: boolean;                          // false = fără subtitrări
  music?: string | null;                        // alt sunet: calea piesei din media; null = fără muzică
  drop_s?: number;                              // alt sunet: secunda drop-ului din piesă
  sfx?: boolean;                                // false = fără efectele sonore (M3c)
  end_card?: boolean;                           // false = fără cardul final cu CTA (M2g)
  subtitle_style?: SubtitleStyle;               // block, word sau karaoke (K1)
}

/** Verifică forma lui overrides (vine din JSON scris de alții); aruncă un mesaj clar la prima abatere. */
export function parseOverrides(raw: unknown): VariantOverrides {
  if (raw === undefined || raw === null) return {};
  if (typeof raw !== 'object' || Array.isArray(raw)) throw new Error('overrides trebuie să fie un obiect');
  const o = raw as Record<string, unknown>;
  const known = ['shot_order', 'hook_text', 'on_screen_text', 'subtitles', 'music', 'drop_s', 'sfx', 'end_card', 'subtitle_style'];
  const extra = Object.keys(o).filter((k) => !known.includes(k));
  if (extra.length) throw new Error(`overrides: câmpuri necunoscute: ${extra.join(', ')}`);
  if (o.shot_order !== undefined && (!Array.isArray(o.shot_order) || !o.shot_order.every(Number.isInteger) || !o.shot_order.length))
    throw new Error('overrides.shot_order trebuie să fie o listă nevidă de numere de cadru');
  if (o.hook_text !== undefined && typeof o.hook_text !== 'string') throw new Error('overrides.hook_text trebuie să fie text');
  if (o.on_screen_text !== undefined && (typeof o.on_screen_text !== 'object' || o.on_screen_text === null ||
      !Object.values(o.on_screen_text).every((v) => typeof v === 'string'))) throw new Error('overrides.on_screen_text: { "<cadru>": "text" }');
  if (o.subtitles !== undefined && typeof o.subtitles !== 'boolean') throw new Error('overrides.subtitles trebuie să fie true/false');
  for (const k of ['sfx', 'end_card']) if (o[k] !== undefined && typeof o[k] !== 'boolean') throw new Error(`overrides.${k} trebuie să fie true/false`);
  if (o.subtitle_style !== undefined && !(CLIPPING.styles as readonly unknown[]).includes(o.subtitle_style))
    throw new Error(`overrides.subtitle_style: ${CLIPPING.styles.join(', ')}`);
  if (o.music !== undefined && o.music !== null && typeof o.music !== 'string') throw new Error('overrides.music: cale sau null');
  if (o.drop_s !== undefined && (typeof o.drop_s !== 'number' || o.drop_s < 0)) throw new Error('overrides.drop_s: secundă ≥ 0');
  return o as VariantOverrides;
}

/** Storyboard-ul variantei: o copie cu ordinea, textele și muzica schimbate. */
export function applyOverrides(sb: Storyboard, ov: VariantOverrides): Storyboard {
  const out: Storyboard = structuredClone(sb);
  if (ov.shot_order) out.order = [...ov.shot_order];
  for (const [idx, text] of Object.entries(ov.on_screen_text ?? {})) {
    const shot = out.shots.find((s) => s.index === Number(idx));
    if (shot) shot.on_screen_text = text || undefined;
  }
  if (ov.hook_text !== undefined) {
    const first = out.order?.[0] ?? [...out.shots].sort((a, b) => a.index - b.index)[0]?.index;
    const shot = out.shots.find((s) => s.index === first);
    if (shot) shot.on_screen_text = ov.hook_text || undefined;
  }
  if (ov.subtitles === false) { for (const s of out.shots) delete s.dialogue; out.subtitles = false; }   // și cele din vorbire (M2e)
  if (ov.subtitle_style) out.subtitle_style = ov.subtitle_style;
  if (ov.music !== undefined || ov.drop_s !== undefined) {
    out.music = { ...out.music };
    if (ov.music !== undefined) out.music.asset = ov.music ?? undefined;
    if (ov.drop_s !== undefined) out.music.drop_s = ov.drop_s;
  }
  return out;
}
