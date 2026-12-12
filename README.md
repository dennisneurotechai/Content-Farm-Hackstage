# Content Farm

### O fabrică de conținut AI: un om scrie o idee, sistemul livrează clipul gata de postat.

**Neurotech AI la HackStage · 12–13 decembrie 2026 · București · Content & Production**

> **[Deschide prezentarea (PDF)](Prezentare-Content-Farm.pdf)** · [prezentarea pe o pagină](https://hackstage.neurotechagency.net/prezentare/) · [aplicația live](https://hackstage.neurotechagency.net)

| | |
| --- | --- |
| **Aplicația, live** | https://hackstage.neurotechagency.net |
| **Prezentarea, pe o pagină** | https://hackstage.neurotechagency.net/prezentare/ (copie: https://contentfarm.ro) |
| **Prezentarea (PDF, 12 slide-uri)** | [Prezentare-Content-Farm.pdf](Prezentare-Content-Farm.pdf) · https://hackstage.neurotechagency.net/neurotech-ai.pdf |
| **Video demo** | https://hackstage.neurotechagency.net/neurotech-ai.mp4 |

---

## Ideea

Muzica se descoperă astăzi pe TikTok și Reels. Un artist sau un festival are nevoie de clipuri noi în fiecare zi, iar fiecare clip cere idee, filmare, montaj și postare. Echipele de conținut nu țin ritmul.

**Content Farm schimbă ecuația.** Omul rămâne regizorul și decide ce se spune și ce iese în lume. Producția o face o echipă de agenți AI: ei scriu, regizează, filmează, montează, publică și învață din ce a prins.

Un singur brief. Un clip gata de feed. Cu fața și vocea artistului, cu acordul lui.

## Cum arată, de la brief la clip

**Pornim de la un om.** Un brief de câteva rânduri:

> „Clip pentru Beach, Please!: viața de zi cu zi e ca o închisoare, iar Selly are un plan de evadare spre cel mai tare festival din estul Europei. Voiceover cu vocea lui, cadre fără vorbit, muzică și efecte, logoul la final.”

**Sistemul preia de aici:**

1. **Scenariul și regia.** Claude transformă ideea într-un storyboard: replica fiecărui cadru, unghiul, mișcarea camerei, tăietura, momentul în care intră drop-ul.
2. **Cadrele-cheie.** Fiecare cadru primește imaginea de start, cu identitatea reală a artistului. Selly arată ca Selly în fiecare cadru.
3. **Aprobarea omului.** Regizorul vede cadrele și le aprobă sau cere schimbări în cuvinte simple.
4. **Video.** Fiecare cadru prinde viață în 9:16, cu mișcare reală.
5. **Vocea.** Vocea artistului citește voiceover-ul.
6. **Montajul.** Tăieturile cad pe respirația vocii, drop-ul muzicii pe festival și efectele pe mișcare. Subtitrările nu acoperă fețele, iar logoul apare la final. Sunetul e calibrat pentru platforme.
7. **Publicarea.** Clipul pleacă pe TikTok și Instagram cu link spre bilete, iar cifrele se întorc în sistem.

Tot drumul se vede în aplicație: **Brief-uri → „Evadarea spre Beach, Please!”**. Acolo sunt brief-ul, storyboard-ul, cadrele, video-ul pe fiecare cadru și clipul final.

## Mai mult decât un clip

- **Radarul viral.** Urmărește ce crește acum pe TikTok, în România și internațional. Claude spune de ce a prins un clip: personajul, formatul sau trendul. Apoi scrie rețeta pe secunde, ca s-o putem folosi.
- **Clipping.** Dintr-o emisiune întreagă, sistemul găsește cele mai bune 5–10 momente, le taie vertical cu fața în cadru și le scrie titlul și hook-ul.
- **Avatarii.** Din câteva poze, fiecare artist devine un personaj consistent, gata să joace în orice poveste.
- **Editare în text liber.** „Fă finalul mai energic” se transformă într-un clip nou, fără timeline și fără editor.
- **Export pentru Premiere.** Când un editor vrea să pună mâna, primește proiectul complet.

## Cum e construit

| Strat | Ce folosim |
| --- | --- |
| Interfața | React, Vite, TypeScript, pe Cloudflare Pages (`web/`) |
| Creierul | Claude: scenariu, regie, clipping, radarul viral |
| Imaginea | Nano Banana Pro și Z-Image Turbo pe Modal (`pipeline/`, `engine/`) |
| Mișcarea | Seedance 2.5 |
| Vocea și sunetul | ElevenLabs: vocea artistului, efecte sonore |
| Montajul | FFmpeg, Whisper, detecția fețelor (`montage/`, `pipeline/montage_vo.py`) |
| Coloana vertebrală | Supabase: date, fișiere și o coadă de joburi în care fiecare agent își ia munca (`supabase/`, `worker/`) |
| Publicarea | TikTok și Instagram, prin Blotato (`publish/`) |

Design system-ul (culori, tipografie, forme, slide-uri): `docs/design/design-system.md`.

Fiecare piesă e independentă și comunică doar prin baza de date. Poți schimba modelul de video, vocea sau stilul de montaj fără să atingi restul.

## Responsabil, din prima zi

- **Chip și voce reale:** doar ale artiștilor care și-au dat acordul.
- **Etichetare:** tot conținutul generat poartă „Conținut generat cu AI”.
- **Materialele festivalului:** logoul și materialele vin de la organizatori.

## Echipa

**Dennis Borșos** (căpitan) · **Cristian Iosub** · **Răzvan Filote** · **Iulian Stoia**
Neurotech AI · Cluj-Napoca · [neurotechagency.com](https://neurotechagency.com)

Tot ce e aici a fost construit în 24 de ore, la HackStage. Povestea completă, oră cu oră, e în `docs/STATUS.md`.
