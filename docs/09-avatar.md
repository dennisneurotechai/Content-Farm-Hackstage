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

Interfața ghidează fotografierea: o listă de cadre de bifat, cu exemplu pentru fiecare. Pozele se urcă în `media/avatars/<id>/source/`.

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

## Pasul 3: vocea

Clonare ElevenLabs, doar cu acord scris, din 1–3 minute de vorbit curat. Pentru personaje inventate: Voice Design. `voice_id` intră în fișa avatarului.

## Pasul 4: distribuția în producție („+ Avatar”)

La un brief nou, omul alege avatarele din bibliotecă cu butonul **„+ Avatar”** și scrie, pentru fiecare, rolul în poveste și cât apare:

| Avatar | Rol | Prezență |
| --- | --- | --- |
| Selly | Personajul principal, arhetipul evadatului genial cu planul tatuat pe corp | În toate cadrele |
| Cristi | Colegul de celulă | Ocazional |

Scenariul (Claude) primește distribuția și o respectă: cine apare în ce cadru, cine vorbește ce. Fiecare cadru primește automat referințele avatarelor care apar în el.

Rolul se descrie ca arhetip, nu ca personajul din serial: pe ecran și în text nu apare niciun nume, logo sau chip din Prison Break (regula 9.1).

## Acordul și regula 9.2

- Fiecare avatar al unei persoane reale are în fișă acordul: cine, până când, ce e permis. Fără acord, avatarul nu se poate folosi în producție.
- La HackStage, fața și vocea reale generate cu AI sunt permise doar pentru artiștii Global Records. Pentru Selly sau un membru al echipei, întâi confirmarea organizatorilor (întrebarea 1 și 2 din `docs/06-descoperiri.md`). Până atunci, demo-ul folosește personaje inventate, cu același flux.

## Schimbări în date (le face Cristian, după `docs/DECISIONS.md`)

- Tabel nou `avatar_assets`: `id`, `avatar_id`, `kind` (source_photo / sheet_general / sheet_face / sheet_expressions / sheet_hands / sheet_detail / outfit), `label` (de ex. „tatuaj antebraț stâng”), `url`, `status` (pending / approved / rejected), `created_at`.
- În `briefs`, câmpul `cast` (jsonb): listă de `{ avatar_id, role, presence: "all" | "occasional" | "once" }`, în locul lui `avatar_ids[]`.
- În `avatars`, `sheet_url` rămâne planșa generală; restul planșelor stau în `avatar_assets`.
