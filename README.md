# Content Farm · Neurotech AI la HackStage

**Echipa:** Dennis Borșos (căpitan), Cristian Iosub, Răzvan Filote, Iulian Stoia
**Categoria:** Content & Production
**Demo live:** https://hackstage.neurotechagency.net

> **In English:** Content Farm turns a one-line brief into a published short video. It covers the cast (consented digital avatars), the trend, the directed storyboard, keyframes, video with sound, voiceover, the edit, human approval, publishing and metrics. It also clips full episodes into shorts and runs a viral radar on TikTok RO and international. Everything below was built during the hackathon, between Saturday 10:00 and Sunday 10:00.

## Problema

O casă de discuri sau un artist are nevoie de zeci de clipuri pe săptămână pentru TikTok și Reels. Azi le face o echipă: idee, filmare, montaj, postare. E scump, lent și nu învață din ce a mers.

## Ce face sistemul

| Pas | Ce se întâmplă | Unde în cod |
| --- | --- | --- |
| 1. Avatarul | Pozele artistului (cu acordul lui) devin planșe de identitate. Le folosește fiecare cadru, ca fața să rămână aceeași | `engine/`, `pipeline/` |
| 2. Radarul viral | Ia clipurile care cresc din ultima săptămână, din România și din afară. Claude decide dacă a prins personajul, formatul sau trendul și scrie rețeta pe secunde | `worker/src/trend-claude.ts`, `worker/src/apify.ts` |
| 3. Scenariul și regia | Claude scrie scenariul și storyboard-ul: fișa fiecărui cadru, unghiul, mișcarea și tăietura, după regulile din `docs/12-regie.md` | `pipeline/app.py` |
| 4. Cadrele-cheie | Imaginea de start a fiecărui cadru, cu identitatea avatarului din planșe | `pipeline/app.py`, `engine/app.py` |
| 5. Video | Fiecare cadru-cheie e animat în 9:16, cu sunet. Costul fiecărui apel se scrie în tabela `jobs` | `pipeline/app.py` |
| 6. Vocea | Vocea artistului e clonată (cu acord) și citește voiceover-ul | `pipeline/voice.py` |
| 7. Montajul | FFmpeg taie pe pauzele vocii și pune muzica pe drop. Adaugă efecte doar pe mișcări vizibile, subtitrări care nu acoperă fețele, normalizare la -14 LUFS și eticheta „Conținut generat cu AI”. Exportă și XML pentru Premiere | `montage/` |
| 8. Clipping | Dintr-un episod întreg, Whisper transcrie și Claude alege 5–10 momente, cu titlu și hook-uri. Încadrarea urmărește fața | `montage/py/analyze.py`, `worker/src/clip-claude.ts` |
| 9. Aprobarea | Omul vede storyboard-ul, cadrele și clipul. Aprobă, cere modificări în text liber sau exportă în Premiere | `web/` |
| 10. Publicarea și cifrele | TikTok și Instagram prin Blotato, cu link urmărit spre bilet. Cifrele se întorc în sistem | `publish/`, `worker/` |

## Arhitectura, pe scurt

- **Interfața:** React + Vite + TypeScript pe Cloudflare Pages (`web/`)
- **Datele și coada de joburi:** Supabase, cu Postgres, storage și tabela `jobs` (`supabase/migrations/`). Fiecare parte ia din coadă doar joburile ei, așa că piesele nu depind una de alta
- **Generarea:** workeri Python pe Modal (`pipeline/`, `engine/`) și un worker TypeScript pe GPU propriu pentru montaj, clipping și publicare (`worker/`, `montage/`, `publish/`)

## Tool-urile AI

Lista completă, cu locul în cod și ce parte e făcută cu AI: `docs/13-predare.md`.

- **Claude (`claude-opus-5-5`):** scenariu, regie, clipping, radar
- **Nano Banana Pro, prin ElevenLabs:** cadre-cheie cu identitate
- **Z-Image Turbo, pe Modal:** cadre fără personaj
- **Seedance 2.5, prin Higgsfield API:** video
- **ElevenLabs:** clonarea vocii, TTS, efecte sonore
- **Whisper large-v3-turbo și OpenCV YuNet:** local, pe GPU
- **Claude Code:** codul, la fiecare dintre noi

## Regulile evenimentului

- **Persoane reale:** chip și voce doar de la artiștii Global Records care și-au dat acordul la eveniment. Restul conținutului e etichetat AI.
- **Cheile API:** nu sunt în repo; e doar `.env.example`. Cheile stau în secretele Modal și Supabase.
- **Cum am lucrat:** tot istoricul de lucru, ora cu ora, e în `docs/STATUS.md`, iar deciziile, cu ora și cine le-a luat, în `docs/DECISIONS.md`.

## Unde să citești mai departe

- **Tot proiectul pe o pagină:** `docs/00-context-complet.md`
- **Pașii, contractele de date și planul pe ore:** `docs/02-plan.md`
- **Regia și realismul:** `docs/12-regie.md`, `docs/11-realism.md`
- **Editing, clipping și radarul viral:** `docs/14-editing-clipping.md`
