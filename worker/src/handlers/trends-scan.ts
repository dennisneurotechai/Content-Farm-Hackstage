// Handlerul jobului trends.scan (modulul de trend): input { accounts? } (fără el: settings.trend_accounts). Pentru fiecare cont
// citește clipurile recente cu yt-dlp (doar metadate, fără descărcări), calculează potențialul de trend (trends.ts), scrie în trends
// primele TRENDS.top clipuri și sunetele folosite de cel puțin două conturi. Un cont care nu merge nu oprește scanarea (intră în notes).
// Cost zero (nicio plată). Cine îl cere: pagina Trenduri (buton „Scanează”) sau oricine scrie în jobs.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { TRENDS } from '../constants.js';
import { risingSounds, scoreAccount, soundRow, trendRow, type ScoredVideo, type TikTokEntry } from '../trends.js';
import type { TrendStore } from '../trend-store.js';
import type { Handler } from '../types.js';

const run = promisify(execFile);
const YTDLP = fileURLToPath(new URL(`../../${TRENDS.ytDlp}`, import.meta.url));   // yt-dlp din montage/.venv

/** Clipurile recente ale unui cont, doar metadate. */
export async function listAccount(account: string): Promise<TikTokEntry[]> {
  const { stdout } = await run(YTDLP, ['--js-runtimes', `node:${process.execPath}`, '--flat-playlist', '--playlist-end', String(TRENDS.perAccount), '-J',
    '--', `https://www.tiktok.com/@${account}`], { timeout: TRENDS.timeoutMs, maxBuffer: 64 * 1024 * 1024 });
  return ((JSON.parse(stdout) as { entries?: TikTokEntry[] }).entries ?? []);
}

export function trendsScan(store: TrendStore, list: (a: string) => Promise<TikTokEntry[]> = listAccount, now = () => Date.now()): Handler {
  return async (job) => {
    const accounts = (Array.isArray(job.input.accounts) ? (job.input.accounts as string[]) : await store.accounts()).map((a) => a.replace(/^@/, ''));
    if (!accounts.length) throw new Error(`trends.scan: nicio listă de conturi (input.accounts sau settings.${TRENDS.settingsKey})`);
    const nowS = Math.floor(now() / 1000), scannedAt = new Date(now()).toISOString();
    const videos: ScoredVideo[] = [], notes: string[] = [], perAccount: Record<string, number> = {};
    for (const a of accounts) {
      try { const v = scoreAccount(await list(a), nowS); perAccount[a] = v.length; videos.push(...v); }
      catch (e) { notes.push(`@${a}: ${(e instanceof Error ? e.message : String(e)).split('\n').find((l) => l.includes('ERROR')) ?? 'nu s-a putut citi'}`); }
    }
    if (!videos.length) throw new Error(`trends.scan: niciun clip citit; ${notes.join('; ')}`);
    const top = videos.sort((a, b) => b.score - a.score).slice(0, TRENDS.top);
    const sounds = risingSounds(videos);
    const w = await store.upsert([...top.map((v) => trendRow(v, scannedAt)), ...sounds.map((s) => soundRow(s, scannedAt))]);
    return { output: { accounts: perAccount, videos: videos.length, top: top.map((v) => ({ url: v.url, score: v.score, potential: v.potential, why: v.why })),
      sounds: sounds.map((s) => s.sound), ...w, notes }, costUsd: 0 };
  };
}
