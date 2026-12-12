# Ce am descoperit înainte de eveniment

Testele făcute de Dennis vineri, 11 decembrie, înainte de orice linie de cod. Citește-le înainte să alegi un model, să scrii un prompt sau să estimezi un cost. Nu le refacem la eveniment: pornim de la ele.

## 1. Un singur furnizor pentru imagine, video și voce: ElevenLabs

- Contul ElevenLabs al Neurotech (plan cu 1,5 milioane de credite pe lună) are, în același loc, modele video de top (Kling 3 Pro, Veo 3.1 cu Fast și Lite, Seedance 2.5, OmniHuman, Sync Lipsync v3), modele de imagine (Gemini 3 Pro Image, GPT Image, Seedream, Flux) și tot ce ține de voce (Voice Design, clonare, Voice Changer).
- **Are API.** `POST https://api.elevenlabs.io/v1/flows/video` și `flows/image`, cu SDK Python și JS (`elevenlabs.flows.video.create(...)`), rezultatul prin webhook sau prin interogare. Prețul e același ca în aplicație. Cere plan Pro sau mai mare, iar cheia API are nevoie de permisiunea „Image & Video” sau „Flows”.
- **Decizie:** fal.ai iese din plan. Toate apelurile de generare trec prin ElevenLabs. Higgsfield rămâne rezervă, doar dacă ElevenLabs cade.

## 2. Costuri măsurate, nu estimate

| Model | Ce am generat | Credite | Cost aproximativ |
| --- | --- | --- | --- |
| Kling 3 Pro prin ElevenLabs | 5 s, 1080p, cu sunet | 2.545 | 0,50 $, adică 0,10 $/s |
| Veo 3.1 prin ElevenLabs | 8 s, 720p, cu sunet | 9.696 | 1,92 $, adică 0,24 $/s |
| Gemini 3 Pro Image prin ElevenLabs | o imagine, 1K | 914 | 0,18 $ |
| Motorul nostru, Z-Image Turbo pe GPU L40S | o imagine 864×1536 | | câțiva cenți, 6,5 s de generare |

Comparat cu prețul direct de la sursă: Kling 3.0 cu sunet, 1080p, costă 0,168 $/s pe API-ul Kling, iar Veo 3.1 0,40 $/s pe API-ul Gemini. **ElevenLabs e mai ieftin decât sursa**, iar creditele sunt deja plătite în abonament.

Cum ținem costul jos:
- Ciornele pe Veo 3.1 Fast (0,12 $/s la 1080p) sau Lite (0,08 $/s). Doar cadrul aprobat pe Kling 3 Pro sau Veo 3.1 complet.
- Imaginile de bază pe modele de imagine, nu pe video. Video doar pentru cadrele aprobate.
- Un reel de 30 s pe Kling iese cam 3 $. În pitch comparăm cu costul unei producții clasice, nu centul pe secundă.

## 3. Capcane găsite

- **Formatul.** Atât modelul video, cât și cel de imagine au ieșit orizontal, 16:9, deși promptul cerea „vertical 9:16”. Parametrul implicit bate textul. **Regulă:** `aspect_ratio: "9:16"` se trimite mereu ca parametru, niciodată doar în prompt.
- **Stilul se scrie explicit.** Primul test descria stilul doar prin elemente: lumină, culori, haine. A ieșit generic. Cu „in the visual style of the TV series Prison Break (2005)” în prompt, stilul a prins imediat. Numele serialului poate sta în prompt, pentru că promptul nu se publică. Pe ecran, în text sau în sunet nu apare nimic din brand (regula 9.1).
- **Personajele nu sunt consistente între cadre.** Fiecare cadru generat separat, doar din text, scoate alt om. Testul cu celula și tunelul a dat doi deținuți diferiți. **Regulă:** orice cadru cu un personaj pornește de la planșa lui de referință (imagine de intrare), nu doar de la descriere. Vezi punctul 4.
- **O singură poză nu ajunge pentru o față reală.** Testul cu fața lui Dennis, pornit de la o poză mică (12 KB), n-a semănat deloc. O față reală cere fie 15–20 de poze bune pentru un LoRA, fie un model care ia mai multe referințe deodată.
- **Calitatea fără avatar e slabă.** Două personaje inventate, doar din text, n-au dat nivelul reel-ului cu Escobar. Efectul vine din personajul recognoscibil și consistent, nu din model.

## 4. Cum facem personaje consistente (pasul 0, avatarul)

1. **Planșa de personaj:** o imagine cu același personaj din față, profil și trei sferturi, plus corp întreg, pe fundal neutru. Se face o singură dată, se aprobă și se salvează în `avatars.sheet_url`.
2. **Fiecare cadru** cu personajul primește planșa ca referință: modelele de imagine care țin identitatea (Gemini 3 Pro Image, Seedream 5.5, Flux 2 Pro cu mai multe referințe), apoi imagine → video cu Kling 3 Pro sau Seedance 2.5 pornind de la acel cadru.
3. **Față reală** (Selly sau Dennis, doar cu acord și doar dacă organizatorii confirmă): 15–20 de poze, din față, profil, trei sferturi, aproape și până la piept, lumină naturală, fără ochelari, șapcă sau filtre. Cu ele se face planșa, sau un LoRA dacă e timp.
4. **Vocea:** Voice Design pentru un personaj inventat. Clonare doar cu acordul scris al persoanei.

## 5. Vocea și buzele

- Kling 3 Pro și Veo 3.1 generează sunet nativ, cu replica în română și buzele sincronizate. Calitatea româneștii n-a fost încă judecată pe un clip cu avatar: **primul test de sâmbătă**.
- Varianta hibridă (sunetul nativ trecut prin Voice Changer spre vocea avatarului) n-a fost testată încă. Dacă buzele rămân sincronizate, e metoda principală. Dacă nu, mergem pe voce întâi (ElevenLabs), apoi lip-sync (Sync Lipsync v3 sau OmniHuman).

## 5b. Alegerea modelului video final

Primul cadru cu avatar și replică în română se generează pe trei modele, din aceeași imagine de pornire: **Kling 4**, **Seedance 2.5** și **Veo 3.1**. Kling 4 (lansat la sfârșitul lui septembrie) înlocuiește Kling 3 Pro: lip-sync mai precis, până la 30 s dintr-o trecere, până la 15 referințe pentru personaje consistente. Costul lui prin ElevenLabs îl aflăm la prima generare.
- **Româna nu e pe lista oficială de limbi pentru dialog** la Kling 4. Testul decide; dacă româna iese slab pe toate trei, trecem pe voce întâi (ElevenLabs), apoi lip-sync. Câștigă cel la care româna și buzele ies mai bine, la cost comparabil. Rezultatul se scrie în `docs/DECISIONS.md`.
- Seedance n-a fost testat vineri doar din lipsă de timp. E puternic la mișcare realistă și la personaje consistente pe mai multe cadre.
- Wan 3.0 e închis (doar API, fără greutăți publice) și nu e în ElevenLabs, deci ar cere încă un cont. Nu intră azi.
- Wan open-source nu intră azi: varianta open-source (Wan 2.2) face cel mult 720p, în jur de 5 secunde, fără sunet, deci ar cere voce și lip-sync separate. E candidatul pentru video ieftin pe GPU-ul nostru, după HackStage.

## 6. Motorul nostru de imagini

- Motorul Neurotech (Z-Image Turbo pe Modal) rulează și poate fi pornit fără terminal: rândurile scrise în coada din Supabase sunt luate automat la fiecare 15 minute. Stilul Prison Break a ieșit bine.
- **Intră în Content Farm din prima oră, rescris la eveniment** în `engine/` (codul vechi nu se aduce, regula 5.2). Deciziile testate și piesa nouă pentru fișa de avatar sunt în `docs/07-motor-imagini.md`.

## 7. De întrebat organizatorii la check-in, 08:00

1. Putem face avatarul AI al lui Selly, cu acordul lui scris, semnat la eveniment? Regula 9.2 vorbește doar de artiști Global Records.
2. Putem folosi fața și vocea unui membru al echipei, cu acordul lui?
3. Ce materiale (piese, logo-uri, poze de artiști) ne dați și când?
4. Ce cont de test putem folosi pentru publicare în timpul evenimentului?
5. Avem un motor de imagini al nostru, construit înainte; îl rescriem aici de la zero. E în regulă să folosim cunoștințele și alegerile de modele de atunci?

Răspunsurile se scriu în `docs/DECISIONS.md`.
