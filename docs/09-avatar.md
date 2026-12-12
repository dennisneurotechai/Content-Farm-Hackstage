# Avatarul: de la poze reale la personaj consistent în orice cadru

Decis de Dennis, sâmbătă 12 decembrie, 10:21. E primul pas al sistemului și fundația consistenței: dacă fișa avatarului e bună, fiecare cadru iese cu același om.

## Pasul 1: fotografierea (omul, cu orice telefon)

Persoana (cu acord scris) e fotografiată cu un telefon obișnuit, în lumină naturală, fără filtre, fără ochelari sau șapcă, pe un fundal cât mai simplu.

| Set | Ce se fotografiază | Minimum |
| --- | --- | --- |
| Corp întreg | Față, spate, profil stânga, profil dreapta | 4 |
| Față, close-up | Față, profil stânga, profil dreapta, trei sferturi stânga și dreapta, de jos, de sus | 7 |
| Expresii | Serios, zâmbet, vorbind (gura deschisă) | 3 |
| Detalii | Mâinile (ambele părți), fiecare tatuaj, semne distinctive, părul din spate, accesorii | după caz |

### Ghidul pas cu pas (decis de Dennis, 10:26)

Crearea unui avatar e un proces condus de sistem, nu un formular. Sistemul îl ia pe om de mână, cerere cu cerere, până are tot ce trebuie pentru consistență:

1. **Începutul:** numele avatarului și pentru cine e (persoană reală, cu acord, sau personaj inventat, din descriere).
2. **O cerere pe ecran, cu exemplu:** „Fă-i o poză din față, corp întreg, brațele pe lângă corp.” Apoi: „Acum din spate.”, „Profil stânga.”, „Close-up la față, privește drept în cameră.”, „Fă-l să râdă.”, „Acum vorbind, cu gura deschisă.”, „Mâna dreaptă, palma.”, „Mâna dreaptă, dosul palmei.”
3. **Detaliile le descoperă sistemul:** după pozele generale, Claude se uită la ele și cere ce lipsește: „Văd un tatuaj pe antebrațul stâng. Fă o poză de aproape.”, „Are un inel. Fă-i o poză mâinii stângi.”
4. **Verificare la fiecare poză:** sistemul verifică poza (claritate, lumină, unghiul cerut, fața întreagă) și cere refacerea dacă nu e bună, spunând de ce („E prea întuneric, mută-te lângă fereastră.”).
5. **Progresul e vizibil:** bara „Consistență” crește cu fiecare poză bună; la final, sistemul spune ce lipsește, dacă lipsește ceva.
6. **Generarea pachetului:** când setul e complet, sistemul generează planșele (generală, față, expresii, mâini, detalii, ținute), una câte una, fiecare cu Aprobă / Refă.
7. **Vocea și acordul:** înregistrare ghidată pentru voce (textul de citit e pe ecran), apoi acordul: cine, până când, ce e permis.

Pe telefon, ghidul deschide direct camera. Pozele se urcă în `media/avatars/<id>/source/`, fiecare cu eticheta cererii la care răspunde (de ex. `face_laughing`).

## Pasul 2: pachetul avatarului (generat de sistem)

Din poze, sistemul face **o planșă generală și mai multe planșe de detaliu**, nu una singură:

1. **Planșa generală:** corp întreg din față, spate, profil stânga și dreapta, trei sferturi; fundal neutru.
2. **Planșa feței:** close-up din toate unghiurile (față, profile, trei sferturi, de sus, de jos).
3. **Planșa expresiilor:** serios, zâmbet, vorbind, privire intensă.
4. **Planșa mâinilor:** ambele mâini, ambele părți, gesturi.
5. **Planșe de detaliu:** câte una pentru fiecare tatuaj sau semn distinctiv, de aproape, plus părul și accesoriile.
6. **Ținutele:** planșa generală repetată pentru fiecare costum folosit în producție (de exemplu, cămașa chambray de deținut).

Fiecare planșă se aprobă de om. Toate planșele aprobate devin referințe pentru fiecare cadru în care apare personajul.

**Unde se generează: pe GPU-ul nostru** (`engine/`), aproape gratuit:
- `Qwen-Image-Edit-2511` (Apache-2.0) ia pozele reale ca referințe și scoate planșele, păstrând identitatea.
- Opțional, pentru volum: un LoRA Z-Image antrenat pe poze plus planșele aprobate.
- ElevenLabs (Gemini 3 Pro Image) rămâne rezerva, dacă motorul nu e gata la timp. Planșa de test a Deținutului 1 a fost făcută așa, la 10:20, și Dennis a aprobat stilul.

## Pasul 3: vocea (decis 10:54)

Vocea e parte din avatar, la fel de importantă ca fața, și se face tot din interfața noastră, în ghid:

1. **Upload sau înregistrare ghidată:** omul urcă înregistrări cu vocea persoanei (de exemplu ale lui Selly) sau o înregistrează pe loc, citind textele de pe ecran (calm, entuziasmat, șoptit, strigat). Minimum 1–3 minute de vorbit curat, fără muzică.
2. **Verificare automată:** zgomot, muzică pe fundal, durată totală; sistemul cere încă o înregistrare dacă nu ajunge.
3. **Mostra de referință:** din înregistrări se taie automat o mostră curată de 10–20 s, salvată ca `avatar_assets.kind = 'voice_sample'`. Ea merge ca `reference_audios` la modelul video care acceptă referință audio (Seedance 2.5), ca vocea să fie aceeași în toate cadrele, cu buze native.
4. **Clona ElevenLabs:** din aceleași înregistrări se face clona (`avatars.voice_id`), folosită pentru Voice Changer și pentru voce separată când e nevoie.
5. **Progresul se vede:** ghidul arată fiecare pas (urcat, verificat, mostră tăiată, clonă gata), ca la poze.

Doar cu acord scris. Pentru personaje inventate: Voice Design, apoi aceeași mostră de referință generată din vocea creată.

## Pasul 4: distribuția în producție („+ Avatar”)

La un brief nou, omul alege avatarele din bibliotecă cu butonul **„+ Avatar”** și scrie, pentru fiecare, rolul în poveste și cât apare:

| Avatar | Rol | Prezență |
| --- | --- | --- |
| Selly | Personajul principal, arhetipul evadatului genial cu planul tatuat pe corp | În toate cadrele |
| Cristi | Colegul de celulă | Ocazional |

Scenariul (Claude) primește distribuția și o respectă: cine apare în ce cadru, cine vorbește ce. Fiecare cadru primește automat referințele avatarelor care apar în el.

**Referința de rol.** Pentru fiecare avatar ales, omul poate scrie și o referință liberă, de exemplu „ca Michael Scofield din Prison Break: calm, genial, are tot planul tatuat pe corp”. Referința ajută scenariul și prompturile să prindă personajul. E doar internă: nu apare în clip, în subtitrări, în descrierea postării sau în orice alt text publicat, iar chipul actorului nu se copiază niciodată (regula 9.1). Scenariul transformă referința în comportament, ținută și replici proprii.

## Acordul și regula 9.2

- Fiecare avatar al unei persoane reale are în fișă acordul: cine, până când, ce e permis. Fără acord, avatarul nu se poate folosi în producție.
- La HackStage, fața și vocea reale generate cu AI sunt permise doar pentru artiștii Global Records. Pentru Selly sau un membru al echipei, întâi confirmarea organizatorilor (întrebarea 1 și 2 din `docs/06-descoperiri.md`). Până atunci, demo-ul folosește personaje inventate, cu același flux.

## Schimbări în date (le face Cristian, după `docs/DECISIONS.md`)

- Tabel nou `avatar_assets`: `id`, `avatar_id`, `kind` (source_photo / sheet_general / sheet_face / sheet_expressions / sheet_hands / sheet_detail / outfit / voice_source / voice_sample), `label` (de ex. „tatuaj antebraț stâng”), `url`, `status` (pending / approved / rejected), `created_at`.
- În `briefs`, câmpul `cast` (jsonb): listă de `{ avatar_id, role, role_reference, presence: "all" | "occasional" | "once" }`, în locul lui `avatar_ids[]`. `role_reference` e text intern, nu se publică.
- În `avatar_assets`, pentru pozele sursă, `label` e eticheta cererii (de ex. `face_laughing`, `tattoo_left_forearm`), iar `qc` (jsonb) e verificarea automată a pozei.
- În `avatars`, `sheet_url` rămâne planșa generală; restul planșelor stau în `avatar_assets`.
