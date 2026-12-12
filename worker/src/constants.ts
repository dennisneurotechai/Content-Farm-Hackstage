// Constantele workerului folosite de mai multe module: bucket-ul Supabase și varianta implicită.
export const MEDIA_BUCKET = 'media';          // bucket-ul unic din docs/02-plan.md
export const DEFAULT_VARIANT = 'A';           // prima variantă a unui clip
/** Literele variantelor, în ordine: o editare prin text scoate următoarea liberă. */
export const VARIANT_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
/** Claude pentru editările pe care regulile nu le înțeleg (edit-claude.ts). */
export const EDIT_CLAUDE = { model: 'claude-opus-5-5', effort: 'low', maxTokens: 4000, usdPerMTokIn: 4, usdPerMTokOut: 20 } as const;

/**
 * Efectele sonore (M3c): ElevenLabs Sound Effects, POST /v1/sound-generation (docs citite pe 12 dec).
 * Cost: 40 de credite pe secundă cu durata dată; prețul de listă 0,12 $ pe minut = 0,002 $ pe secundă (elevenlabs.io/pricing/api).
 * Durata: cât cadrul din storyboard (+ marginS pentru tăieturi), între minS și maxS.
 */
export const SFX = {
  url: 'https://api.elevenlabs.io/v1/sound-generation',
  model: 'eleven_text_to_sound_v3',
  outputFormat: 'mp3_44100_128',
  promptInfluence: 0.5,
  creditsPerSecond: 40,
  usdPerSecond: 0.002,
  minS: 0.5, maxS: 30, marginS: 1, defaultS: 4,
  pathPrefix: 'sfx',                 // media/scripts/<script_id>/sfx/shot-<n>-<timp>.mp3
} as const;
