# Predarea (E3): sâmbătă 12 dec, 20:00

Pachetul pentru juriu. Îl ține la zi Cristian; fiecare corectează rândul lui. Ultima actualizare: sâmbătă, 15:15.

## Ce predăm

| Ce | Unde | Cine | Stare |
| --- | --- | --- | --- |
| Prototipul (link) | https://hackstage.neurotechagency.net | Răzvan | live |
| Repo, acces de citire pentru juriu | github.com/dennisneurotechai/Content-Farm-Hackstage, cu README pentru mentori | Dennis | README gata; vizibilitatea o setează Dennis |
| Prezentarea (PDF, 12 slide-uri, refăcută duminică la 01:30, cu linkuri și coduri QR) | **https://hackstage.neurotechagency.net/neurotech-ai.pdf** · https://hackstage.neurotechagency.net/prezentare/ (pagina) · copii: https://data.iosub.ro/neurotech-ai.pdf, `media/prezentare/content-farm-neurotech-ai.pdf` (sursa: `docs/prezentare/index.html`) | Cristian | gata, 22:35 |
| Video-ul de prezentare (1:20, 1080p, narațiune cu vocea lui Selly, clonată cu AI, cu acordul lui) | **https://hackstage.neurotechagency.net/neurotech-ai.mp4** · copii identice: https://data.iosub.ro/neurotech-ai.mp4, `media/prezentare/content-farm-demo.mp4` (înregistrarea de ecran mai veche se reface din `docs/video-demo/`) | Cristian | gata, 22:35 |
| Lista tool-urilor AI și ce parte e făcută cu AI | mai jos, în acest fișier | Cristian | gata, de verificat de Dennis |
| Clipurile publicate | TikTok `user978791483` (privat, test); Instagram `neurotech.group` doar clipul aprobat de Dennis | Cristian | TikTok gata; Instagram după aprobare |

## Tool-urile AI folosite în produs

| Tool | La ce | Unde în cod |
| --- | --- | --- |
| Claude (Anthropic API, `claude-opus-5-5`) | Scenariul și storyboard-ul din brief; editările prin text liber (opțional) | `pipeline/`, `worker/src/edit-claude.ts` |
| Z-Image Turbo, pe Modal (motorul nostru) | Cadrele-cheie, imaginile | `engine/` |
| Qwen-Image-Edit-2511, pe Modal | Planșa de avatar din poze (consistența personajelor) | `engine/` |
| Seedance 2.5, prin Higgsfield API | Video cu sunet nativ, cadru cu cadru (Veo scos pe 12 dec, calitate slabă) | `pipeline/app.py` |
| Nano Banana Pro (`gemini-3-pro-image`), prin ElevenLabs | Cadrele-cheie cu identitatea avatarului, din planșe și poze reale | `pipeline/app.py` |
| ElevenLabs Voice Cloning + TTS (`eleven_multilingual_v2`) | Vocea artistului (cu acord) pentru voiceover | `pipeline/voice.py` |
| ElevenLabs Sound Effects (`eleven_text_to_sound_v3`) | Efectele sonore ale cadrelor | `worker/src/sfx.ts` |
| Whisper `large-v3-turbo` (faster-whisper, local pe lab) | Subtitrările pe vorbirea reală, cu timpi pe cuvânt | `montage/py/analyze.py` |
| OpenCV YuNet (local pe lab) | Detecția fețelor, ca textul să nu le acopere | `montage/py/analyze.py` |
| Claude (`claude-opus-5-5`) în clipping | Alege 5–10 momente dintr-un episod întreg, scrie titlul, 3 hook-uri, headline-ul cu cuvânt-cheie, clasa și textul postării; poate urma rețeta unui trend din radar | `worker/src/clip-claude.ts` |
| Claude (`claude-opus-5-5`) în radar | Clasifică primele 20 de clipuri din trend (trend / format / personaj), scrie rețeta pe secunde și cum o folosim | `worker/src/trend-claude.ts` |
| Whisper `large-v3-turbo` pe episodul întreg (GPU pe lab) | Transcrierea cu timpi pe cuvânt a emisiunii (~53 min în ~108 s) | `montage/py/analyze.py` |
| Blotato (API, nu e AI) | Publicarea pe TikTok și Instagram, cifrele | `publish/` |
| Apify `clockworks/tiktok-scraper` (API, nu e AI) | Radarul: clipurile de pe hashtag-uri și căutări, RO și internațional, cu cifre și coperte | `worker/src/apify.ts` |
| yt-dlp (open source, nu e AI) | Episodul de pe YouTube; profilurile TikTok urmărite (doar metadate) | `montage/src/clip-cut.ts`, `worker/src/handlers/trends-scan.ts` |
| Inter Tight și Instrument Serif (fonturi OFL, nu e AI) | Textele presetului Headline | `montage/assets/fonts/` |
| Claude Code (Claude Opus 5.5) | Scrierea codului, cu fiecare dintre noi | tot repo-ul |

Fără AI (cod scris de noi): montajul FFmpeg (tăieturi J/L, smash, beat, drop, normalizare -14 LUFS, cadre arse, card final), coada de joburi și schema Supabase, publicarea și linkul urmărit spre bilet, interfața.

## Ce parte e făcută cu AI

- **Conținutul:** scenariul, imaginile, video-ul cu vocea, efectele sonore. Toate sunt etichetate „Conținut generat cu AI” pe clip, o singură dată, în colț, iar la publicare primesc eticheta AI a platformei.
- **Analizele din montaj:** transcrierea și detecția fețelor, rulate local, fără date personale.
- **Codul:** scris la eveniment, între 10:00 și 20:00, cu Claude Code; fiecare commit e în istoria repo-ului.
- **Oameni reali:** doar Selly și Dizo (rețeaua Global Records), cu acord complet dat la eveniment. Restul personajelor sunt fictive.

## Cifre măsurate (din `jobs.cost_usd`, nu estimate)

| Clip | Video | Scenariu | Efecte | Imagini | Montaj, publicare | Total |
| --- | --- | --- | --- | --- | --- | --- |
| `a880b631` „Planul de pe piept”, 7 cadre, 24 s | 3,60 $ | 0,22 $ | 0,06 $ | 0,02 $ | 0 $ (pe lab) | **3,91 * |

Clipul-vedetă (Selly și Dizo) se adaugă aici când e montat.

**Clipping din emisiuni (măsurat):** un episod de ~53 min costă **~0,20 $** la Claude pentru alegerea momentelor (3 extrageri: 0,59 $ în total), iar transcrierea, tăierea, încadrarea și montajul rulează pe lab, cost zero. La 5–8 momente pe episod: **~0,03–0,04 $ pe clip**, cu 1–3 variante fiecare.

**Radarul de trenduri (măsurat):** ~0,09 $ Claude pe scanare (clasificarea primelor 20) + ~0,45 $ Apify (8 căutări × 15 clipuri, din creditul gratuit de 5 $ pe lună).
