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

/** Alegerea momentelor din emisiuni (K1): Claude pe transcriere, cu ieșire structurată; prețul Opus 5.5 ca la EDIT_CLAUDE. */
export const CLIP_CLAUDE = { model: 'claude-opus-5-5', effort: 'medium', maxTokens: 8000, usdPerMTokIn: 4, usdPerMTokOut: 20 } as const;
/** Variantele fiecărui moment 9:16: numele presetului → stilul subtitrărilor (K1, CC4); fiecare cu hook-ul ei (Moment.hooks). */
export const CLIP_VARIANTS = { headline: 'block', signature: 'word', clean: 'karaoke' } as const;   // CC4: numele = presetul (web/ le afișează)
/**
 * Preseturile clipping-ului (docs/14-editing-clipping.md): headline (implicit: emisiune cu doi oameni) = tăietura rămâne 16:9
 * (landscapeHeight), montajul o pune pe negru cu titlul sus, în 3 variante cu titluri diferite (Moment.headlines); vertical = reîncadrare 9:16 pe față, cu variantele CLIP_VARIANTS.
 */
export const CLIP_PRESETS = { default: 'headline', landscapeHeight: 720, headlineVariants: { headline: 'headline', 'headline-2': 'headline', 'headline-3': 'headline' } } as const;

/**
 * Trendurile (modulul de trend, trends.scan): ce clipuri de pe TikTok o iau în sus, pe o listă urmărită de conturi.
 * Sursa: profilurile publice prin yt-dlp (doar metadate, nu descărcăm clipurile altora). Hashtag-urile și sunetele direct
 * nu merg (extractoarele tiktok:tag / tiktok:sound sunt stricate, Creative Center cere semnătură), deci pornim de la conturi.
 * perAccount: câte clipuri recente citim pe cont; maxAgeDays: mai vechi nu contează; top: câte clipuri scriem în trends.
 * Scorul (0–100) = viteza (vizualizări pe oră, log între vphLow și vphHigh) + de câte ori bate mediana contului
 * + rata de implicare + rata de distribuire/salvare, cu ponderile din weights. O singură citire: viteza e o aproximare (media de la postare).
 */
export const TRENDS = {
  perAccount: 15, maxAgeDays: 14, top: 20, risingHours: 72, minViews: 1000,
  vphLow: 100, vphHigh: 100_000, outperfFull: 3, engagementFull: 0.15, shareFull: 0.05,
  weights: { velocity: 40, outperf: 30, engagement: 15, share: 15 },
  settingsKey: 'trend_accounts', hashtagsKey: 'trend_hashtags', searchesKey: 'trend_searches',
  categoriesKey: 'trend_categories',
  // Clipurile din căutări (Cristian, 13 dec 00:05: „cel mai bun trend” era un cont rusesc cu 607 urmăritori): sub minFollowers nu intră deloc,
  // iar reperul „normal” e cel puțin followersFloor, ca un cont mic să nu ia punctajul maxim la depășire doar pentru că e mic
  minFollowers: 5000, followersFloor: 20_000,                // categoriile bifate (trend-categories.ts); când există, înlocuiesc cele trei chei de mai sus
  apifyActor: 'clockworks~tiktok-scraper', apifyPerQuery: 15, apifyTimeoutS: 240, apifyDays: 7, ytDlp: '../montage/.venv/bin/yt-dlp', timeoutMs: 120_000,
  coverBackfill: 60, coverTimeoutMs: 30_000,   // copertele lipsă completate la fiecare scanare (cel mult atâtea), cu yt-dlp pe clipul TikTok
} as const;
/** Clasificarea radarului (personaj / format / trend) cu Claude pe primele classifyTop clipuri: doar text și cifre. */
export const TREND_CLAUDE = { model: 'claude-opus-5-5', effort: 'low', maxTokens: 16000, classifyTop: 40, usdPerMTokIn: 4, usdPerMTokOut: 20 } as const;

/**
 * Posterul fiecărui clip (13 dec, viteza paginilor): o imagine WebP mică lângă MP4, același drum cu `_poster.webp` în loc de `.mp4`
 * (ex. clips/<id>/A.mp4 → clips/<id>/A_poster.webp). Interfața (web/src/components/Media.tsx, posterOf) o arată în liste
 * în loc să încarce clipul. atS: cadrul de copertă (același ca #t=0.5 din web); width: lățimea în pixeli; quality: WebP 0–100.
 */
export const POSTER = { atS: 0.5, width: 480, quality: 70, suffix: '_poster.webp', contentType: 'image/webp' } as const;

/**
 * Regizorul brief-ului (brief.direct, 13 dec): Claude, în rolul unui regizor și scenarist cu experiență foarte mare,
 * transformă brief-ul omului în JSON-ul de regie. Efort high: e decizia creativă de bază a clipului; prețul Opus 5.5 ca mai sus.
 * DIRECTION: unde se salvează în media (briefs/<id>/regie.json) și versiunea formatului (cheile explicate în docs/18-regizor.md).
 */
export const DIRECT_CLAUDE = { model: 'claude-opus-5-5', effort: 'high', maxTokens: 16000, usdPerMTokIn: 4, usdPerMTokOut: 20 } as const;
// version 2 (13 dec): editing.style_dose / styles_applied / style_reason și references_use (stilurile de editare, referințele)
export const DIRECTION = { dir: 'briefs', file: 'regie.json', version: 2, maxRefImages: 6, maxPropImages: 6, contentType: 'application/json; charset=utf-8' } as const;
