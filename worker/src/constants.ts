// Constantele workerului folosite de mai multe module: bucket-ul Supabase și varianta implicită.
export const MEDIA_BUCKET = 'media';          // bucket-ul unic din docs/02-plan.md
export const DEFAULT_VARIANT = 'A';           // prima variantă a unui clip
/** Literele variantelor, în ordine: o editare prin text scoate următoarea liberă. */
export const VARIANT_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
/** Claude pentru editările pe care regulile nu le înțeleg (edit-claude.ts). */
export const EDIT_CLAUDE = { model: 'claude-opus-5-5', effort: 'low', maxTokens: 4000, usdPerMTokIn: 4, usdPerMTokOut: 20 } as const;
