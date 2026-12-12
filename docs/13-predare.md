# Predarea (E3): sâmbătă 12 dec, 20:00

Pachetul pentru juriu. Îl ține la zi Cristian; fiecare corectează rândul lui. Ultima actualizare: sâmbătă, 15:15.

## Ce predăm

| Ce | Unde | Cine | Stare |
| --- | --- | --- | --- |
| Prototipul (link) | https://hackstage.neurotechagency.net | Răzvan | live |
| Repo, acces de citire pentru juriu | github.com/dennisneurotechai/Content-Farm-Hackstage (privat) | Dennis (proprietarul repo-ului: Settings → Collaborators, cu numele de GitHub ale juriului) | de făcut |
| Prezentarea sau video-ul | de pus aici | Dennis (pitch), Răzvan (video de rezervă) | de făcut |
| Lista tool-urilor AI și ce parte e făcută cu AI | mai jos, în acest fișier | Cristian | gata, de verificat de Dennis |
| Clipurile publicate | TikTok `user978791483` (privat, test); Instagram `neurotech.group` doar clipul aprobat de Dennis | Cristian | TikTok gata; Instagram după aprobare |

## Tool-urile AI folosite în produs

| Tool | La ce | Unde în cod |
| --- | --- | --- |
| Claude (Anthropic API, `claude-opus-5-5`) | Scenariul și storyboard-ul din brief; editările prin text liber (opțional) | `pipeline/`, `worker/src/edit-claude.ts` |
| Z-Image Turbo, pe Modal (motorul nostru) | Cadrele-cheie, imaginile | `engine/` |
| Qwen-Image-Edit-2511, pe Modal | Planșa de avatar din poze (consistența personajelor) | `engine/` |
| Veo 3.1 și Veo 3.1 Fast, prin ElevenLabs (`flows/video`) | Video cu sunet nativ, cadru cu cadru | `pipeline/` |
| Seedance 2, prin ElevenLabs | Rezervă pentru acțiuni grele | `pipeline/` |
| ElevenLabs Sound Effects (`eleven_text_to_sound_v3`) | Efectele sonore ale cadrelor | `worker/src/sfx.ts` |
| Whisper `large-v3-turbo` (faster-whisper, local pe lab) | Subtitrările pe vorbirea reală, cu timpi pe cuvânt | `montage/py/analyze.py` |
| OpenCV YuNet (local pe lab) | Detecția fețelor, ca textul să nu le acopere | `montage/py/analyze.py` |
| Blotato (API, nu e AI) | Publicarea pe TikTok și Instagram, cifrele | `publish/` |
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
