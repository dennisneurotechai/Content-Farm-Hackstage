# Content Farm: Neurotech AI la HackStage

Citește acest fișier la începutul fiecărei sesiuni. E sursa unică de adevăr pentru toată echipa și pentru Claude-ul fiecăruia.

## Ce construim, într-o frază

Un sistem AI care duce un brief până la clipul publicat: avatar digital, trend, documentare, scenariu, imagini, video cu voce, montaj și variante, aprobare și editare de om, publicare, cifre și învățare din ce a prins.

## Unde e restul contextului

| Fișier | Ce conține |
| --- | --- |
| `docs/00-context-complet.md` | Tot proiectul pe o pagină: rezultatul urmărit, sistemul, echipa, task-urile, descoperirile. Punctul de pornire pentru orice om sau chat nou |
| `docs/08-impartire.md` | **Cine ce face:** cele 8 micro-sisteme, proprietarul fiecăruia, orele, predările între oameni |
| `docs/09-avatar.md` | **Avatarul:** protocolul de fotografiere, pachetul de planșe (generală + detalii), distribuția „+ Avatar” cu roluri, schimbările în date |
| `docs/10-productie-video.md` | **Producția video:** cadru-cheie de start (și de final) pe motorul nostru, animare cu sunet nativ, fără lanțuri de ultim frame, testul de modele cu costuri |
| `docs/11-realism.md` | **Realismul, arma noastră:** rețeta promptului în 9 blocuri și finisajul fotografic automat din `engine/` |
| `docs/12-regie.md` | **Regia:** fișa fiecărui cadru, limbajul vizual blocat, regula 180° și 30°, tăieturile și tranzițiile, ritmul pe TikTok / Reels, checklistul storyboard-ului |
| `docs/01-context.md` | Evenimentul, organizatorii, juriul, regulamentul, ce s-a decis în call-uri |
| `docs/02-plan.md` | Arhitectura, pașii, contractele de date, planul pe ore, demo-ul |
| `docs/03-tasks.md` | Task-urile pe oameni, cu criterii de „gata” și dependențe |
| `docs/04-hero-clip.md` | Clipul-vedetă: fișa temei „evadare”, stilul vizual, storyboard-ul |
| `docs/05-standard-neurotech.md` | Cum lucrăm la Neurotech: procedura de design, stil, reguli (rezumat) |
| `docs/05b-standard-neurotech-complet.md` | Standardul Neurotech integral: fluxul Claude Design → cod → GitHub → Cloudflare, toate regulile de UI |
| `docs/06-descoperiri.md` | **Ce am aflat din testele de vineri:** furnizorul, costurile măsurate, capcanele, personajele consistente. Citește-l înainte de orice prompt sau model |
| `docs/07-motor-imagini.md` | Motorul nostru de imagini (Z-Image pe Modal): deciziile testate, cum îl rescriem în `engine/`, piesa nouă pentru fișa de avatar |
| `docs/00-start.md` | Pornirea de sâmbătă, 08:00–10:15, pas cu pas, cum rămânem sincroni și promptul de start pentru Claude-ul fiecăruia |
| `docs/14-editing-clipping.md` | **Editing, clipping, radarul viral:** regulile NeuroEdits, preseturile, fluxul de clipping din episoadele lui Selly, scorurile de viralitate (Cristian) |
| `docs/13-predare.md` | **Predarea (20:00):** linkuri, acces juriu, tool-urile AI, ce parte e făcută cu AI, costul măsurat pe clip |
| `docs/design/design-system.md` | **Design system-ul Neurotech și Content Farm:** culori, tipografie, forme, mișcare, rețeta pentru slide-uri |
| `docs/16-noaptea-fine-tuning.md` | **Planul nopții 12–13 dec:** fluxul voiceover cap-coadă din aplicație, stilul de editing învățat din reel-urile artistului, cine ce face |
| `docs/17-reteta-standard.md` | **Rețeta standard de execuție:** regie, cadre-cheie, video, cadre vorbite, montaj, recuzită (validată în testele din noaptea de 12–13 dec) |
| `docs/STATUS.md` | Starea la zi: ce e gata, ce urmează, ce blochează. Se actualizează des |
| `docs/DECISIONS.md` | Deciziile luate, cu ora și cine a decis |

## Regulile evenimentului care schimbă felul în care lucrăm

- **Cod doar între sâmbătă 12 dec, 10:00, și duminică 13 dec, 10:00.** Fără cod adus de acasă. Bibliotecile open-source sunt permise. Ideile, planurile și cercetarea (fișierele din `docs/`) sunt permise.
- **Predarea: sâmbătă 12 dec la 20:00** (decalată de organizatori, anunțată la 15:14; inițial duminică la 10:00). Link la prototip, repo (acces de citire pentru juriu), prezentare sau video, plus lista tool-urilor AI folosite.
- **Chip și voce reale: doar artiști Global Records, cu materialele organizatorilor.** Orice altă persoană reală e interzisă. Tot conținutul AI se etichetează.
- **Muzică, logo-uri, nume: doar din materialele organizatorilor.**
- **Date personale:** datele publice și cele ale oamenilor cu acord (artiștii Global, echipa) pot ajunge la Claude și la celelalte tool-uri AI (decizia lui Dennis, 12 dec, 17:00). Datele altor persoane private nu se folosesc.

## Cine deține ce

Execuția e la trei oameni: Dennis, Cristian, Răzvan. Iulian circulă printre mese (organizatori, materiale, juriu), fără task-uri de cod. Împărțirea completă: `docs/08-impartire.md`.

Fiecare scrie doar în folderul lui. Așa nu ne călcăm pe cod.

| Folder | Proprietar | Ce e acolo |
| --- | --- | --- |
| `web/` | Răzvan | Interfața: avatare, brief, storyboard, clipuri, aprobare, cifre |
| `pipeline/` | Dennis | Documentare, scenariu, imagini, video, voce, variante |
| `engine/` | Dennis | Motorul nostru de imagini pe Modal (Z-Image Turbo, LoRA, fișa de avatar), rescris la eveniment după `docs/07-motor-imagini.md` |
| `montage/` | Cristian | Montajul cu FFmpeg, lista de piste, exportul XML pentru Premiere |
| `publish/` | Cristian | Modulul de publicare: Instagram și TikTok, ambele prin Blotato (decizia din 12 dec, 12:05); colectarea cifrelor |
| `worker/` | Cristian | Workerul de joburi pe lab: ia din `jobs` doar tipurile lui (montaj, publicare, cifre) |
| `supabase/migrations/` | Cristian | Schema bazei de date. Orice schimbare se anunță în `docs/DECISIONS.md` |
| `docs/design/` | Răzvan | Capturile ecranelor aprobate în Claude Design |
| `docs/research/` | Toți | Formate de trend, brief-uri de demo, cifre din industrie |
| `docs/` | Toți | Contextul; `STATUS.md` îl actualizează fiecare |

Părțile comunică doar prin tabelele Supabase și prin formatele din `docs/02-plan.md`. Dacă ai nevoie de ceva din folderul altuia, îi scrii, nu îl modifici.

## Regula de aur: fiecare mișcare se scrie în context

Orice schimbare făcută de oricare dintre noi (cod, schemă, prompt, decizie, test, problemă găsită) se scrie în context **în același commit** cu schimbarea. Fără excepții. Așa, Claude-ul oricui știe în orice moment exact unde suntem, fără să întrebe pe nimeni.

Ce se scrie unde:
- **Fiecare commit:** o linie nouă, sus, în jurnalul din `docs/STATUS.md`: ora, cine, ce s-a schimbat, ce înseamnă pentru ceilalți. Și rândul tău din tabelul de sus, actualizat.
- **O decizie care îi atinge pe alții** (un câmp nou într-un tabel, un format schimbat, un model ales, un task mutat): și în `docs/DECISIONS.md`.
- **Un task terminat:** bifat în `docs/03-tasks.md`.
- **Ceva care schimbă planul** (o poartă ratată, o funcție tăiată): și în `docs/02-plan.md`.

Un commit care schimbă cod, dar nu atinge `docs/STATUS.md`, nu se face.

## Ritualul fiecărei sesiuni Claude Code

La început:
1. `git pull`
2. Citește `CLAUDE.md`, jurnalul din `docs/STATUS.md` (ce s-a schimbat de la ultima ta sesiune), `docs/DECISIONS.md` și task-urile tale din `docs/03-tasks.md`.
3. Spune ce task iei și scrie-l în `docs/STATUS.md` la „În lucru”, cu un commit doar pentru asta.

La fiecare schimbare:
1. Commit mic, cu mesaj clar, doar în folderul tău, plus actualizarea contextului (regula de aur).
2. `git pull --rebase`, apoi `git push`. Imediat, nu la finalul zilei.

## Reguli de cod

- Stack: React + Vite + TypeScript pentru `web/`; Supabase (Postgres, storage, edge functions, regiunea eu-central-1); workerii de generare în TypeScript sau Python; FFmpeg pentru montaj; Cloudflare Pages pentru interfață.
- AI: Claude API pentru scenarii și documentare. **Imaginile pe motorul nostru** (`engine/`, Z-Image Turbo pe Modal), cu ElevenLabs imagine ca rezervă și pentru planșa de avatar până trece testul. **ElevenLabs API pentru** video (`flows/video`: Kling 4, Seedance 2.5 sau Veo 3.1 pentru final, după testul din prima oră; Veo 3.1 Fast/Lite pentru ciorne, Sync Lipsync, OmniHuman) și voce (Voice Design, clonare cu acord, Voice Changer). Higgsfield doar ca rezervă. Fără fal.ai (vezi `docs/06-descoperiri.md`).
- `aspect_ratio: "9:16"` se trimite mereu ca parametru, nu doar în prompt. Orice cadru cu personaj primește planșa personajului ca imagine de referință.
- Cheile API nu intră niciodată în repo. Doar `.env.example` cu numele variabilelor. Cheile reale le pune fiecare local sau în secretele Supabase.
- Orice apel la un model video sau de voce se scrie în tabela `jobs` cu costul lui. Costul pe clip e o cifră pe care o arătăm juriului, deci trebuie măsurat, nu estimat.
- Nu genera de mai multe ori „ca să vezi”. Bugetul e limitat.
- Interfața urmează `docs/05-standard-neurotech.md`: stil Apple, pastile rotunde, umbre în loc de chenare, fără emoji, diacritice corecte.

## Porțile de control

- **Sâmbătă 14:00:** un clip făcut automat cap-coadă, oricât de urât.
- **Sâmbătă 18:00:** primele clipuri publicate pe contul de test.
- **Sâmbătă 18:30:** îngheț (propus de Cristian, de confirmat). Doar reparații, repetiții, video de rezervă.
- **Sâmbătă 20:00:** predare (decalată de la duminică 10:00).
