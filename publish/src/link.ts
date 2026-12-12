// Linkul urmărit spre bilet (M3): codul scurt, destinația cu UTM și URL-ul public al funcției Edge „go”.
// Funcții pure; rândul din public.links îl scrie handlerul publish.post.
import { randomInt } from 'node:crypto';
import { LINK, type Platform } from './constants.ts';

const ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789';            // fără 0/o, 1/l: se citesc ușor

/** Cod aleator de LINK.codeLength caractere; respectă CHECK-ul din migrarea 3 (^[a-z0-9]{6,16}$). */
export const newCode = (): string => Array.from({ length: LINK.codeLength }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');

/** Linkul de bilet cu UTM; păstrează parametrii existenți. */
export function withUtm(ticketUrl: string, platform: Platform, content: string): string {
  const u = new URL(ticketUrl);
  u.searchParams.set('utm_source', platform);
  u.searchParams.set('utm_medium', LINK.utmMedium);
  u.searchParams.set('utm_campaign', LINK.utmCampaign);
  u.searchParams.set('utm_content', content);
  return u.toString();
}

/** URL-ul public al linkului urmărit. */
export const trackedUrl = (supabaseUrl: string, code: string) => `${supabaseUrl.replace(/\/+$/, '')}/functions/v1/go/${code}`;
