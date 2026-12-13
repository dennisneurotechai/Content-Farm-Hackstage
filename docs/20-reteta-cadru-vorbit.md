# Rețeta cadrului vorbit cu avatarul unui artist (13 dec, 09:15)

Rețeta care a dat clipul „propriul meu avatar AI” (14 s, plan mediu), aprobat de Dennis și urcat în platformă. Făcută de mână în ElevenLabs Flows, prin conectorul MCP; încă nu e în `pipeline/`.

Flow-ul: https://elevenlabs.io/app/flows/urBvKECjEMg5AveMfgmQ (nodurile „LIVE 1–3” sunt lanțul gata de refolosit).

## Pașii

| Pas | Model | Intrări | Ce iese |
| --- | --- | --- | --- |
| 1. Cadrul-mamă | Nano Banana Pro (`gemini-3-pro-image`), 9:16, 2K | cele 3 planșe ale avatarului (`sheet_detail`, `sheet_face`, `sheet_general`) | artistul într-un loc neutru (interior, canapea, lampă), plan mediu |
| 2. Vocea | Eleven v4, clona artistului | replica, cu tag-uri de ton în engleză | pista audio exactă |
| 3. Video | Seedance 2.5, 1080p, durata = replica + 1 s | cadrul-mamă + cele 3 planșe ca `reference_images`, vocea ca `reference_audios` | mișcare, gesturi și față foarte bune; vorbirea e recreată de model, deci se bâlbâie |
| 4. Vocea exactă | Sync Lipsync 3 | video-ul de la pasul 3 + pista de la pasul 2 | clipul final: imaginea de la 3, vorbele exacte de la 2 |

## Ce am învățat pe drum

- **Fața se dă prin poze, nu prin text.** Orice descriere a feței în cuvinte (nas, maxilar, obraji) a tras fața spre alt om. Promptul descrie doar scena, jocul și gesturile.
- **Prim-plan mai fidel:** editare pe cadrul existent cu două propoziții („înlocuiește fața și capul cu cele din pozele 2–4, restul rămâne neatins”), nu o descriere lungă.
- **OmniHuman 1.5** ține buzele pe voce, dar netezește pielea și deschide gura prea mult. Respins.
- **Seedance 2.5 cu prim cadru + referințe** nu merge: API-ul refuză (`Reference images/videos/audios cannot be used with start or end frame`). Cadrul intră ca prima imagine de referință, iar promptul spune că video-ul se deschide pe exact acea compoziție.
- **Seedance tratează audio-ul ca mostră de voce**, nu ca pistă finală. De aceea pasul 4 e obligatoriu când textul trebuie respectat cuvânt cu cuvânt.
- **Replicile lungi se taie în două cadre** (plan mediu, apoi prim-plan): peste ~14 s crește riscul de derivă, iar tăietura arată natural.
- **Jocul reținut:** „small natural mouth movements, relaxed jaw, never over-articulates”, gesturi mici, cameră fixă.
- ElevenLabs a blocat la încărcare poza biletului Beach, Please! (termeni de utilizare), deci recuzita cu logo nu poate intra ca referință acolo.

## Costuri măsurate (credite ElevenLabs, preț întreg)

| Ce | Credite |
| --- | --- |
| Cadru-mamă, 2K, 3 referințe | 1.523 |
| Voce, 13 s | 137 |
| Seedance 2.5 cu referințe, 1080p | ~6.270 pe secundă (14 s = 87.716) |
| Seedance 2.5 cu referințe, 720p | ~2.800 pe secundă (8 s = 22.407) |
| Seedance 2.5 din prim cadru, fără referințe, 1080p / 720p | ~3.130 / ~1.400 pe secundă |
| Sync Lipsync 3 | ~740 pe secundă (14 s = 10.381) |

Un clip vorbit de 14 s la 1080p: aproximativ 100.000 de credite (~20 $). La 720p: aproximativ 50.000.

## De făcut ca să intre în `pipeline/`

Un job nou (de ex. `talk.seedance`) care face pașii 2–4 pe un cadru-cheie aprobat. De verificat întâi numele parametrilor din API-ul `flows/video` pentru modul cu referințe și pentru Sync Lipsync; în `pipeline/app.py` există azi doar varianta cu `start_frame`.
