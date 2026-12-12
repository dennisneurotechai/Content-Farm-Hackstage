// Regulile testului de modele video (docs/10-productie-video.md, cererea lui Dennis din 12 dec, 22:50).
// Folosit de scripts/test-modele-video.ts; funcții pure, testate în tests/video-test.test.ts.

/** Durata cerută, adusă la ce acceptă modelul: Veo doar 4/6/8 s (cea mai apropiată, la egalitate cea mai mare), restul secunde întregi. */
export function durationFor(model: string, wanted: number): number {
  if (model.startsWith('veo')) return [4, 6, 8].reduce((best, x) => (Math.abs(x - wanted) < Math.abs(best - wanted) || (Math.abs(x - wanted) === Math.abs(best - wanted) && x > best) ? x : best));
  return Math.max(1, Math.round(wanted));
}

/** Raportul de aspect trimis: Seedance vrea „auto” (ia încadrarea din cadrul de start, ca în pipeline/app.py); restul 9:16. */
export function aspectFor(model: string): string {
  return model.startsWith('bytedance') ? 'auto' : '9:16';
}

/** Un refuz la trimitere (model necunoscut, rezoluție nesuportată) nu pornește nicio generare și nu costă. */
export function isFreeRejection(status: number): boolean {
  return status === 400 || status === 403 || status === 404 || status === 422;
}

/** Creditele consumate de o generare: diferența contorului contului înainte și după (null dacă altcineva a consumat între timp și iese negativ). */
export function creditsUsed(before: number, after: number): number | null {
  const d = after - before;
  return d >= 0 ? d : null;
}
