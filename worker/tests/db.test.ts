// Testul migrării 1 pe un Postgres real, pornit temporar în Docker pe lab:
// aplică stub-ul Supabase + toate migrările din supabase/migrations/, apoi rulează verificările din tests/db/queue-assertions.sql.
// Se sare dacă Docker lipsește.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('../../', import.meta.url));            // rădăcina repo-ului
const MIGRATIONS_DIR = `${root}supabase/migrations/`;                      // toate migrările, în ordinea numelui
const DIR = fileURLToPath(new URL('./db/', import.meta.url));
const IMAGE = 'postgres:17';                                                // aceeași versiune majoră ca Supabase
const NAME = `cf-test-pg-${process.pid}`;

const hasDocker = (() => { try { execFileSync('docker', ['info'], { stdio: 'ignore' }); return true; } catch { return false; } })();

/** Rulează un fișier SQL în container; aruncă la prima eroare. */
function psql(file: string): string {
  return execFileSync('docker', ['exec', '-i', NAME, 'psql', '-q', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1'],
    { input: readFileSync(file), encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
}

describe.skipIf(!hasDocker)('migrările pe Postgres', () => {
  beforeAll(() => {
    execFileSync('docker', ['run', '-d', '--rm', '--name', NAME, '-e', 'POSTGRES_PASSWORD=test', IMAGE], { stdio: 'ignore' });
    // așteaptă până primește conexiuni (cel mult ~30 s)
    for (let i = 0; i < 60; i++) {
      try { execFileSync('docker', ['exec', NAME, 'psql', '-U', 'postgres', '-c', 'select 1'], { stdio: 'ignore' }); return; }
      catch { execFileSync('sleep', ['0.5']); }
    }
    throw new Error('Postgres nu a pornit');
  }, 60_000);
  afterAll(() => { execFileSync('docker', ['rm', '-f', NAME], { stdio: 'ignore' }); });

  it('se aplică și coada se comportă conform contractului', () => {
    psql(`${DIR}stub-supabase.sql`);
    for (const f of readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort()) psql(MIGRATIONS_DIR + f);
    expect(psql(`${DIR}queue-assertions.sql`)).toContain('ASSERTIONS_OK');
  }, 60_000);
});
