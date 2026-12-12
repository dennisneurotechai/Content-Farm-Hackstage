// Teste pentru loadConfig (src/config.ts): credențiale obligatorii, valori implicite, numere invalide.
import { describe, expect, it } from 'vitest';
import { DEFAULTS, loadConfig } from '../src/config.js';

const base = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'k' };

describe('loadConfig', () => {
  it('fără credențiale → eroare care le numește', () => {
    expect(() => loadConfig({})).toThrow(/SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY/);
  });
  it('valorile implicite', () => {
    const c = loadConfig(base);
    expect(c).toMatchObject({ workerId: DEFAULTS.workerId, pollMs: DEFAULTS.pollMs, staleMinutes: DEFAULTS.staleMinutes });
  });
  it('număr invalid → eroare', () => {
    expect(() => loadConfig({ ...base, POLL_MS: 'abc' })).toThrow(/POLL_MS/);
  });
});
