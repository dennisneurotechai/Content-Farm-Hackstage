// Constantele publicării (M3), într-un singur loc: API-ul Blotato, platformele, așteptările, UTM, textul AI.
// Folosite de blotato.ts, post.ts, link.ts, metrics.ts și de handlerele din worker/.

/** API-ul Blotato v2 (spec: https://backend.blotato.com/openapi.json). */
export const BLOTATO = {
  baseUrl: 'https://backend.blotato.com/v2',
  keyHeader: 'blotato-api-key',
} as const;

/** Platformele pe care publicăm; aceleași valori ca în CHECK-ul din posts.platform (migrarea 1). */
export const PLATFORMS = ['instagram', 'tiktok'] as const;
export type Platform = (typeof PLATFORMS)[number];

/** TikTok: cine vede postarea (Blotato e aplicație auditată, deci public e permis). */
export const TIKTOK_PRIVACY_DEFAULT = 'PUBLIC_TO_EVERYONE';

/** Cât așteptăm publicarea în job: după asta, postarea rămâne pending și o termină metrics.collect. */
export const PUBLISH_POLL = { intervalMs: 5000, maxMs: 180_000 } as const;

/** Linkul urmărit: codul din URL și UTM-urile adăugate la linkul de bilet. */
export const LINK = { codeLength: 8, utmMedium: 'social', utmCampaign: 'contentfarm' } as const;

/** Rândul care încheie orice text de postare (regula 9.2: conținutul AI se etichetează). */
export const AI_CAPTION = 'Conținut generat cu AI.';

/** Potrivirea postărilor noastre cu cele publicate de Blotato când URL-ul e doar al profilului (postări private). */
export const MATCH_WINDOW_MS = 10 * 60_000;
