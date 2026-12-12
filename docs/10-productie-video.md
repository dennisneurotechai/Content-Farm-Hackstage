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

## Testul de modele din 12 dec, 23:30 (cerut de Dennis, rulat prin API de Cristian)

Aceleași 3 cadre-cheie (A: Selly în celulă, F: fuge prin ploaie, H: la festival), promptul lui Dennis întocmai, 9:16, 1080p, sunet nativ. Rulat cu `worker/scripts/test-modele-video.ts` (configurarea în `test-modele-video.json`), pe contul ElevenLabs al lui Cristian. Clipurile: `media/teste/modele-video/`.

**Ce acceptă API-ul (`flows/video`):** doar `creatify-aurora`, `creatify-aurora-2`, `veo-3.1-generate-001`, `veo-3.1-fast-generate-001`, `bytedance-seedance-v2`, `-v2-fast`, `-v2-mini`, `-v2.5`. Din lista cerută (Kling 4, Kling 2.5 Turbo, Seedance 2.5 Flash, Veo 3.1 Lite, LTX 2 Fast, MiniMax H3, Wan) **niciunul nu e în API**, doar în interfața Creative. Seedance (toate) e blocat pe cont: 403 `model_access_denied`, cere aprobare de la suportul ElevenLabs. Deci din `pipeline/` merge azi doar Veo.

**Creditele:** se taxează la trimitere și se rambursează dacă moderarea blochează clipul. Măsurate din contorul contului.

| Model | Cadru | Credite (6 s) | Fața | Mișcarea | Fizica | Nota |
| --- | --- | --- | --- | --- | --- | --- |
| Veo 3.1 Fast | A | 5 454 | parțial: când lasă capul în jos devine mai tânăr, îi apare mustață | viteză reală | ok | 3 |
| Veo 3.1 Fast | F | 0 (rambursat) | blocat de moderare | – | – | – |
| Veo 3.1 | A | 14 544 | da, stabilă pe tot clipul | viteză reală | ok; ploaia pe geam aproape statică | 4 |
| Veo 3.1 | F | 0 (rambursat) | blocat de moderare | – | – | – |
| Veo 3.1 | H | 14 544 | da | viteză reală | brățara apare pe ambele încheieturi; mulțimea, laserele și confetti ok | 4 |
| Seedance 2.5 / 2 Fast | A, F | 0 | refuzat: model blocat pe cont | – | – | – |

Durata: Veo primește doar 4, 6 sau 8 s, deci 5 s a devenit 6 s. Sunetul: ambianță fără voce la A, mulțime și muzică la H. H nu s-a rulat pe Veo Fast (fața s-a schimbat la A).

**Concluzie:** din API, Veo 3.1 e singurul model de producție bun azi (fața și viteza reală, ≈ 2 400 de credite pe secundă). Cadrul F (alergare frontală, față mare) e blocat de moderare pe ambele Veo; trebuie un cadru-cheie mai larg sau din spate. Kling 4 și Seedance rămân doar dacă ElevenLabs deblochează Seedance pe cont sau dacă le rulăm manual în Creative.
