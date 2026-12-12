// Corpul cererii POST /v2/posts pentru Instagram (Reel) și TikTok, cu eticheta AI pe ambele,
// și textul postării. Funcții pure, folosite de handlerul publish.post din worker/.
import { AI_CAPTION, TIKTOK_PRIVACY_DEFAULT, type Platform } from './constants.ts';

/** Corpul postării Blotato. mediaUrl trebuie să fie deja pe domeniul Blotato (uploadMedia). */
export function postBody(platform: Platform, accountId: string, text: string, mediaUrl: string, tiktokPrivacy = TIKTOK_PRIVACY_DEFAULT) {
  const target = platform === 'tiktok'
    ? { targetType: 'tiktok', privacyLevel: tiktokPrivacy, disabledComments: false, disabledDuet: false, disabledStitch: false,
        isBrandedContent: false, isYourBrand: false, isAiGenerated: true }          // eticheta AI TikTok
    : { targetType: 'instagram', mediaType: 'reel', shareToFeed: true, isAiGenerated: true };  // eticheta AI Instagram
  return { post: { accountId, content: { text, mediaUrls: [mediaUrl], platform }, target } };  // fără scheduledTime: publicare imediată
}

/**
 * Textul postării: textul dat de creier (input.caption) sau titlul + CTA din storyboard,
 * apoi linkul urmărit (dacă există) și, mereu, eticheta AI. Câte un paragraf fiecare.
 */
export function caption(opts: { custom?: string; title?: string; ctaText?: string; link?: string }): string {
  const head = opts.custom?.trim() || [opts.title, opts.ctaText].filter(Boolean).join('\n');
  return [head, opts.link, AI_CAPTION].filter(Boolean).join('\n\n');
}
