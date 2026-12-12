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

Verdictul (româna, buzele, realismul, fața față de planșă) se trece aici și în `docs/DECISIONS.md`.

## Ce înseamnă pentru `engine/` (Dennis)

Motorul face nu doar planșele, ci și **cadrele-cheie** ale fiecărui cadru: tip de job `keyframe`, cu `refs` (planșele avatarelor din cadru), `prompt`, `aspect 9:16`, opțional `end_of` (cadrul-cheie de final). Prioritatea de azi: Qwen-Image-Edit cu referințe multiple pe Modal.
