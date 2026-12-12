// Modulul de trend, partea pură: din metadatele clipurilor TikTok (yt-dlp, profiluri publice) calculează potențialul de trend
// al fiecărui clip (viteză, cât bate mediana contului, implicare, distribuiri) și sunetele care apar la mai multe conturi.
// Folosit de handlers/trends-scan.ts; rezultatul intră în tabela trends (citită de pagina Trenduri a lui Răzvan).
import { TRENDS } from './constants.js';

/** Un clip TikTok, cum îl dă yt-dlp --flat-playlist -J (câmpurile folosite). */
export interface TikTokEntry {
  followers?: number;                                                    // urmăritorii autorului (doar din Apify)
  region?: string;                                                       // RO sau INT (de unde vine căutarea)
  source?: string;                                                       // cont:@x, hashtag:#x sau căutare:„x”
  cover?: string;                                                        // coperta (din Apify: videoMeta.coverUrl)
  thumbnails?: { id?: string; url: string }[];                           // copertele din yt-dlp: id cover / originCover / dynamicCover
  id: string; url?: string; uploader?: string; channel?: string; title?: string; description?: string; track?: string; artists?: string[];
  duration?: number; timestamp?: number; view_count?: number; like_count?: number; comment_count?: number; repost_count?: number; save_count?: number;
}

/** Coperta clipului: cea dată de Apify, altfel „cover” din yt-dlp, altfel „originCover”, altfel prima; fără, null. */
export function coverOf(e: TikTokEntry): string | null {
  const t = e.thumbnails ?? [];
  return e.cover ?? t.find((x) => x.id === 'cover')?.url ?? t.find((x) => x.id === 'originCover')?.url ?? t[0]?.url ?? null;
}

/** Clipul cu cifrele calculate și scorul. */
export interface ScoredVideo {
  id: string; url: string; account: string; description: string; hashtags: string[]; sound: string | null; duration_s: number | null;
  posted_at: string; age_h: number; views: number; likes: number; comments: number; shares: number; saves: number;
  views_per_hour: number; outperformance: number; engagement_rate: number; share_rate: number; score: number;
  potential: 'în creștere' | 'peste medie' | 'normal'; why: string;
  region?: string; source?: string; followers?: number;
  cover?: string | null;                                                 // URL-ul coperții de pe CDN-ul TikTok (semnat, ~2 zile; fiecare scanare îl reîmprospătează)
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const r = (x: number, d = 3) => Math.round(x * 10 ** d) / 10 ** d;
export function median(xs: number[]): number {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b), m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
export const hashtags = (t: string) => [...new Set([...t.matchAll(/#([\p{L}\p{N}_]+)/gu)].map((m) => m[1].toLowerCase()))];

/** Sunetul unui clip: null pentru „original sound” (nu e un sunet de trend). */
export function soundOf(e: TikTokEntry): string | null {
  const t = (e.track ?? '').trim();
  if (!t || /^(original sound|sunet original|son original)/i.test(t)) return null;
  return e.artists?.length ? `${t} · ${e.artists.join(', ')}` : t;
}

/**
 * Scorul clipurilor unui cont, la momentul nowS (secunde): doar clipurile din ultimele maxAgeDays, cu minViews;
 * mediana contului se ia pe toate clipurile citite (cele fixate sus nu strică ordinea: filtrăm după timestamp).
 */
export function scoreAccount(entries: TikTokEntry[], nowS: number, baseline?: (e: TikTokEntry) => number): ScoredVideo[] {
  const views = entries.map((e) => e.view_count ?? 0).filter((v) => v > 0);
  const med = median(views) || 1;
  const base = baseline ?? (() => med);                                  // reperul de „normal”: mediana contului, sau ce dă apelantul
  const w = TRENDS.weights;
  const out: ScoredVideo[] = [];
  for (const e of entries) {
    const v = e.view_count ?? 0, ts = e.timestamp ?? 0;
    if (!ts || v < TRENDS.minViews || nowS - ts > TRENDS.maxAgeDays * 86400) continue;
    const ageH = Math.max(1, (nowS - ts) / 3600);
    const likes = e.like_count ?? 0, comments = e.comment_count ?? 0, shares = e.repost_count ?? 0, saves = e.save_count ?? 0;
    const vph = v / ageH, outp = v / Math.max(1, base(e)), eng = (likes + comments + shares + saves) / v, shr = (shares + saves) / v;
    const sv = clamp01(Math.log10(vph / TRENDS.vphLow) / Math.log10(TRENDS.vphHigh / TRENDS.vphLow));
    const score = Math.round(w.velocity * sv + w.outperf * clamp01(outp / TRENDS.outperfFull) + w.engagement * clamp01(eng / TRENDS.engagementFull) + w.share * clamp01(shr / TRENDS.shareFull));
    const rising = ageH <= TRENDS.risingHours && outp >= 1.5;
    const why = [`${Math.round(vph).toLocaleString('ro-RO')} vizualizări/oră`, baseline ? `${r(outp, 1)}× urmăritorii autorului` : `${r(outp, 1)}× mediana contului`,
      `implicare ${r(eng * 100, 1)}%`, `distribuiri + salvări ${r(shr * 100, 1)}%`, rising ? `postat acum ${Math.round(ageH)} h` : ''].filter(Boolean).join(' · ');
    const desc = (e.description ?? e.title ?? '').trim();
    const account = e.uploader ?? e.channel ?? '';
    out.push({ id: e.id, url: e.url ?? `https://www.tiktok.com/@${account}/video/${e.id}`, account, cover: coverOf(e), description: desc, hashtags: hashtags(desc),
      sound: soundOf(e), duration_s: e.duration ?? null, posted_at: new Date(ts * 1000).toISOString(), age_h: r(ageH, 1), views: v, likes, comments, shares, saves,
      views_per_hour: Math.round(vph), outperformance: r(outp, 2), engagement_rate: r(eng, 4), share_rate: r(shr, 4), score,
      potential: rising ? 'în creștere' : outp >= 1.5 ? 'peste medie' : 'normal', why,
      ...(e.region && { region: e.region }), ...(e.source && { source: e.source }), ...(e.followers !== undefined && { followers: e.followers }) });
  }
  return out;
}

/** Sunetele folosite de cel puțin două conturi diferite, cu scorul mediu și exemplele. */
export function risingSounds(videos: ScoredVideo[]): { sound: string; accounts: string[]; score: number; examples: string[] }[] {
  const by = new Map<string, ScoredVideo[]>();
  for (const v of videos) if (v.sound) by.set(v.sound, [...(by.get(v.sound) ?? []), v]);
  return [...by.entries()].map(([sound, vs]) => ({ sound, accounts: [...new Set(vs.map((v) => v.account))],
    score: Math.round(vs.reduce((a, v) => a + v.score, 0) / vs.length), examples: vs.sort((a, b) => b.score - a.score).slice(0, 3).map((v) => v.url) }))
    .filter((s) => s.accounts.length >= 2).sort((a, b) => b.score - a.score);
}

/** Textul fără emoji (standardul interfeței: fără emoji), cu spațiile strânse. */
export const noEmoji = (t: string) => t.replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{1F3FB}-\u{1F3FF}]/gu, '').replace(/\s+/g, ' ').trim();

/** Rândul din trends pentru un clip (structure: câmpurile din docs/DECISIONS.md, citite de pagina Trenduri). */
export function trendRow(v: ScoredVideo, scannedAt: string) {
  return {
    name: (noEmoji(v.description.replace(/#[\p{L}\p{N}_]+/gu, '')) || `Clip @${v.account}`).slice(0, 120),
    hook: noEmoji(v.description.split('\n')[0]).slice(0, 200) || null,
    sound_cue: v.sound, source_url: v.url,
    structure: { type: 'video', platform: 'TikTok', account: v.account, region: v.region ?? 'RO', source: v.source ?? `cont:@${v.account}`, score: v.score, potential: v.potential, why: v.why, hashtags: v.hashtags,
      posted_at: v.posted_at, age_h: v.age_h, duration_s: v.duration_s, scanned_at: scannedAt,
      cover: v.cover ?? null,                                            // anteprima din pagina Trenduri (web/)
      metrics: { views: v.views, likes: v.likes, comments: v.comments, shares: v.shares, saves: v.saves, views_per_hour: v.views_per_hour,
        outperformance: v.outperformance, engagement_rate: v.engagement_rate, share_rate: v.share_rate } },
  };
}

/** Rândul din trends pentru un sunet folosit de mai multe conturi. */
export function soundRow(s: { sound: string; accounts: string[]; score: number; examples: string[] }, scannedAt: string) {
  return { name: s.sound, hook: null, sound_cue: s.sound, source_url: s.examples[0] ?? null,
    structure: { type: 'sound', platform: 'TikTok', score: s.score, accounts: s.accounts, examples: s.examples, scanned_at: scannedAt,
      why: `folosit de ${s.accounts.length} conturi urmărite` } };
}
