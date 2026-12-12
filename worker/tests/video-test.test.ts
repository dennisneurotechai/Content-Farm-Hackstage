// Testele regulilor testului de modele video (src/video-test.ts).
import { describe, expect, it } from 'vitest';
import { aspectFor, creditsUsed, durationFor, isFreeRejection } from '../src/video-test.js';

describe('durationFor', () => {
  it('Veo: 5 s devine 6 s (cea mai apropiată, la egalitate cea mai mare)', () => expect(durationFor('veo-3.1-lite-generate-001', 5)).toBe(6));
  it('Veo: 4 s rămâne 4 s', () => expect(durationFor('veo-3.1-fast', 4)).toBe(4));
  it('Kling: 5 s rămâne 5 s', () => expect(durationFor('kling-4', 5)).toBe(5));
  it('rotunjește la secunde întregi', () => expect(durationFor('ltx-v2-fast', 4.6)).toBe(5));
});

describe('aspectFor', () => {
  it('Seedance: auto', () => expect(aspectFor('bytedance-seedance-v2.5-flash')).toBe('auto'));
  it('restul: 9:16', () => expect(aspectFor('kling-4')).toBe('9:16'));
});

describe('isFreeRejection', () => {
  it('422 nu costă', () => expect(isFreeRejection(422)).toBe(true));
  it('500 nu e un refuz sigur', () => expect(isFreeRejection(500)).toBe(false));
});

describe('creditsUsed', () => {
  it('diferența contorului', () => expect(creditsUsed(1000, 1450)).toBe(450));
  it('negativ = necunoscut', () => expect(creditsUsed(1000, 900)).toBeNull());
});
