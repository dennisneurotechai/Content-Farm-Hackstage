# Producția video: cum facem fiecare cadru

Decis de Dennis, sâmbătă 12 decembrie, 10:48, după testul cu planșa Deținutului 1.

## Principiul

Control total pe fiecare cadru, consistență de personaj, buze sincronizate. Imaginile le face **motorul nostru**; ElevenLabs (sau orice model plătit) face doar ce nu putem face noi: animarea cu sunet.

## Fluxul pe un cadru

1. **Cadrul-cheie de start** (motorul nostru, `engine/`): imaginea primului frame al cadrului, generată cu planșele avatarelor care apar ca referințe (Qwen-Image-Edit cu referințe multiple; Z-Image cu LoRA când există). Format 9:16.
2. **Cadrul-cheie de final, doar când contează unde se termină** (o ușă care se deschide, o tranziție spre cadrul următor, o poziție precisă): tot de la motorul nostru, cu aceleași referințe.
3. **Animarea cu sunet nativ** (ElevenLabs API): modelul primește start frame (și end frame, dacă există), planșa ca referință, promptul cu acțiunea, camera și **replicile scrise în prompt, în română**. Modelul generează vocea direct pe buze: sincronizarea e nativă.
4. **Fiecare cadru pornește dintr-un cadru-cheie proaspăt, ancorat pe planșă.** Nu lanțuim „ultimul frame devine primul” de la un cadru la altul, pentru că identitatea alunecă puțin cu fiecare generare și se adună.
5. **Excepția:** o singură acțiune continuă mai lungă decât poate genera modelul (de ex. fuga pe coridor). Atunci luăm ultimul frame ca start pentru continuare, dar tot cu planșa ca referință, ca să nu alunece fața. Unde modelul poate, generăm direct mai lung (Kling 4 și Seedance 2.5 merg până la 30 s), ca să evităm tăietura.

## Vocea

- Implicit: **sunet nativ** din modelul video, cu replicile în prompt. Buzele sunt sincronizate din generare. Vocile ElevenLabs puse peste video sunt foarte greu de sincronizat cu buzele, deci nu sunt calea principală.
- Consistența vocii între cadre: de testat Seedance 2.5 cu `reference_audios` (o mostră a vocii personajului), ca vocea să fie aceeași în fiecare cadru, cu buze native. Varianta de rezervă: sunet nativ, apoi Voice Changer pe pista de voce (aceleași silabe, aceleași momente, deci buzele rămân sincronizate).

## Testul din 10:50 (același cadru, același prompt, start frame comun)

| Model | Durată | Credite (preț întreg) | Cost aproximativ | Observații |
| --- | --- | --- | --- | --- |
| Kling 4 | 6 s, 1080p | 4.272 | ≈ 0,85 $ (≈ 0,14 $/s) | |
| Seedance 2.5 | 6 s, 1080p | 18.796 | ≈ 3,70 $ (≈ 0,62 $/s) | cel mai scump; acceptă referință audio |
| Veo 3.1 | 8 s, 1080p | 9.696 | ≈ 1,92 $ (≈ 0,24 $/s) | |

**Verdictul lui Dennis (11:11):** Seedance 2.5 a ieșit cel mai bine ca clip. Kling 4 rămâne pentru cadrele simple, Veo 3.1 doar pentru ciorne. Seedance devine modelul pentru dialog și scenele importante, cu prețul lui (≈ 0,62 $/s), de aceea routerul îl folosește doar acolo.

## Ce înseamnă pentru `engine/` (Dennis)

Motorul face nu doar planșele, ci și **cadrele-cheie** ale fiecărui cadru: tip de job `keyframe`, cu `refs` (planșele avatarelor din cadru), `prompt`, `aspect 9:16`, opțional `end_of` (cadrul-cheie de final). Prioritatea de azi: Qwen-Image-Edit cu referințe multiple pe Modal.

## Alegerea automată a modelului (decis 10:54)

Seedance 2.5 e foarte scump (≈ 0,62 $/s), deci nu rulează tot pe el. Sistemul (`pipeline/`, routerul de modele) alege pentru fiecare job unealta potrivită și arată în interfață, înainte de rulare, modelul ales și costul estimat:

| Ce trebuie făcut | Unde rulează | Cost |
| --- | --- | --- |
| Editare, montaj, variante, subtitrări, schimbare de muzică, tăieturi | Lab-ul lui Cristian (FFmpeg, `worker/`) | zero |
| Imagini: planșe, cadre-cheie, fundaluri | Motorul nostru (`engine/`, Modal) | câțiva cenți |
| Cadre simple: mișcare, ambient, fără dialog sau cu o replică scurtă | Kling 4 | ≈ 0,14 $/s |
| Ciorne și previzualizări | Veo 3.1 Lite sau Fast | 0,05–0,12 $/s |
| Dialog cu voce consistentă, documentar, mai multe replici ale aceluiași personaj | Seedance 2.5 cu `reference_audios` (mostra vocii din fișa avatarului) | ≈ 0,62 $/s |

Reguli:
- Routerul alege după tipul cadrului din storyboard (`shot.kind`: `ambient`, `action`, `dialogue`, `documentary`) și după cine vorbește în el.
- Omul poate schimba modelul pe un cadru din interfață, înainte de rulare.
- Fiecare job scrie în `jobs` modelul, durata și costul real.
- Pragurile se reglează după verdictul testului din 10:50.
