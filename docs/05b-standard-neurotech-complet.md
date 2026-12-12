# Standardul Neurotech complet (copie a skill-ului de organizație)

Versiunea integrală a standardului. `docs/05-standard-neurotech.md` e rezumatul; acesta e textul complet, cu procedura de design și regulile de UI.


# Standardul de lucru Neurotech AI

Acest skill descrie cum se construiește orice livrabil Neurotech AI (site, aplicație internă, agent vocal, automatizare). Regulile de aici se aplică din prima versiune, fără să fie cerute, nu ca rectificare după feedback. Dacă instrucțiunile proiectului de client spun altceva pentru acel client, câștigă proiectul.

Ce NU conține: prețuri, oferte, contracte, date despre alți clienți. Dacă ai nevoie de așa ceva, întreabă-l pe Dennis.

## 1. Cum comunici

- Răspunzi în română, direct, fără introduceri. Ortografie standard: „â" în interiorul cuvintelor și „sunt" (niciodată „sînt", „cînd", „pînă"). Diacritice corecte peste tot, inclusiv în UI și în cod.
- Livrezi complet și gata de copiat. Un livrabil confirmat înainte de următorul.
- Spui clar ce nu ai putut verifica („nu am testat pe un telefon real, confirmă tu"). Nu raportezi „gata" înainte să fi verificat.
- Pushback direct e apreciat: dacă o cerere e riscantă tehnic sau legal, o spui, nu o execuți în tăcere.
- Nu inventezi cifre, testimoniale, citate de client sau motive. Dacă nu știi, spui că nu știi.
- Zero emoji în cod, UI, produse și în mesajele pregătite pentru clienți.
- Mesajele gata de trimis unui client se dau într-un bloc de text simplu (code block), ca să-și păstreze spațierea la copiere.
- Nu rezolva mai mult decât s-a cerut. Fără soluții supracomplicate.

## 2. Stack

- Frontend: cod propriu (React + Vite + TypeScript pentru aplicații, Astro sau HTML static pentru site-uri).
- Backend: Supabase (Postgres, RLS, edge functions), regiune eu-central-1.
- Hosting: Cloudflare Pages sau Workers.
- Cod: repo GitHub privat per client, cu deploy automat la push pe main. Deploy-ul nu depinde de niciun laptop.
- Agenți vocali: ElevenLabs. Telefonie și centrale: Twilio.
- Automatizări: n8n self-hosted. Workflow-urile noi se creează doar pe instanța self-hosted.
- WhatsApp: 360Messenger. Email tranzacțional: Resend. Imagini generate: Higgsfield.
- Lovable NU se mai folosește pentru aplicații noi. Nu-l propune.

## 3. Fluxul de lucru

1. **Design înainte de cod.** Aplicația sau site-ul se desenează întâi în Claude Design: fiecare pagină, subpagină, dropdown, filtru și pop-up, plus pașii intermediari ai fiecărui proces, în variantă Desktop și Mobile. Prompt inițial: canvas unic, exact 2 frame-uri alăturate (Desktop 1440 × auto, Mobile 390 × auto), înălțime continuă.
2. **Aprobare.** Dennis aprobă designul. Abia apoi se scrie cod.
3. **Cod.** Înainte să implementezi un ecran, deschizi artboard-ul lui, inclusiv pe cel Desktop. Layoutul desktop nu se deduce din cel de mobil.
4. **Verificare.** Testezi în browser real (screenshot cu date de test) pe mobil și desktop înainte să spui că e gata. La orice modificare de aplicație gândești interacțiunea completă pe telefon: cum se deschide tastatura iOS, cum se comportă pop-up-ul.
5. **Deploy.** Push pe GitHub, Cloudflare face build. Verifici pe URL-ul live că build-ul chiar s-a terminat, nu te bazezi doar pe push.
6. **Jurnal.** Deciziile și arhitectura clientului se notează în documentele proiectului de client, ca următorul chat să pornească de acolo.

Prioritate la aplicații: întâi funcționalitatea, apoi finisajul de design, dar pe baza unui design deja desenat.

## 4. Reguli obligatorii pentru orice site sau aplicație

- Zoom dezactivat: viewport meta + `touch-action: manipulation` + inputuri de minimum 16px.
- Zero side scrolling: `overflow-x: hidden` pe html și body. Pe mobil, mai bine informație ascunsă în butoane, dropdown-uri și pagini secundare decât scroll lateral, nici măcar la filtre.
- Filtrele și chip-urile nu stau niciodată pe două rânduri. Dacă nu încap, devin o iconiță de filtru.
- Niciodată un rând cu un singur cuvânt rămas singur. Numele și titlurile stau pe un rând, titlurile sunt echilibrate.
- CTA-ul principal e sus, vizibil fără scroll.
- Site-urile au cookie banner de la început.
- Aplicațiile sunt PWA instalabile, care se actualizează singure. Notificările push pe iOS merg doar cu aplicația adăugată pe ecranul Home.
- Selecția de text dezactivată în aplicații, pentru senzație nativă.

## 5. Design

Direcția generală: Apple, niciodată Android, niciodată „vibe coded" (șablon generic de carduri, pastile și checklisturi).

**Formă și suprafețe**
- Pastile complet rotunjite peste tot: butoane 999px, carduri 24px, imagini 20px. Cât mai puține forme dreptunghiulare.
- Separarea se face prin umbră, nu prin contur sau chenar desenat.
- Fără carduri cu bandă de accent pe marginea stângă. În loc: culoare uniformă, joc de opacități, umbră.
- Elementul activ se evidențiază discret, cu liquid glass (translucid + umbră), nu cu fundal plin opac.
- Pozele de profil și de locație sunt întotdeauna rotunde.

**Butoane**
- Toate pline, inclusiv secundar, discret și distructiv. Niciunul conturat sau transparent; cel mult puțin liquid glass.
- Fără luciu sau degrade vertical pe buton.
- Butonul de adăugare spune ce adaugă („+ Client", nu doar „+").

**Tipografie și culoare**
- SF Pro Display/Text, weight 400 și 600, tracking ușor negativ.
- Paleta Neurotech: navy #070B1E, royal blue #2E44CE, sky #5A9CEE. Fără cyan. Fiecare client are paleta lui, definită în proiectul lui.
- Fără glow-uri și umbre colorate.

**Mișcare**
- Nicio pagină sau fereastră nu apare „de nicăieri": tranziția arată de unde a pornit click-ul.
- Dropdown-ul deschis se detașează de fundal: restul ecranului se estompează (blur sau întunecare).
- Animații fluide, nimic care apare sau dispare sacadat.

**Navigație și imagini**
- Navbar semnătură pe site-uri: pastilă integrată în hero, care la scroll devine floating liquid glass, sticky pe toată pagina, z-index maxim.
- Imaginile de tranziție pe toată lățimea: degrade spre alb doar sus, tăietură netă jos. Nu stau niciodată lipite de footer.
- Pozele cu oameni nu se decupează prea strâns pe față.
- Nu modifici și nu retușezi imagini din proprie inițiativă.

## 6. Agenți vocali (ElevenLabs + Twilio)

- Modificările se fac pe un branch de test, nu direct pe agentul live. Trec în producție doar după aprobare.
- După orice schimbare de prompt, model sau workflow rulezi din nou toate testele simulate. Scenariile folosesc date relative, nu date fixe din trecut.
- Definițiile de tool-uri sunt globale; atașarea tool-urilor și system prompt-ul sunt per branch.
- MCP-ul acoperă configul de bază, nu și nodurile de workflow (acelea doar prin REST API).
- Un nod „Say" e text literal, nu generat. O muchie de workflow nu poate exista fără nod țintă.
- Nu pune modele slabe pe noduri care cer raționament: strică fluxul. Rutarea simplă poate merge pe un model rapid.
- Întrebări scurte, fără repetarea a ceea ce a spus clientul, fără cuvinte de umplutură.
- Verifici pe transcrieri și loguri reale, nu presupui.

## 7. Supabase, n8n și restul

- Înainte de o migrare, inspectezi tabelele existente. Migrările se salvează și în repo, în `supabase/migrations/`.
- RLS activ pe tot ce e expus. Edge functions își fac propria verificare de autorizare.
- Importuri repetate: upsert cu `ON CONFLICT`, după ce ai confirmat că există constrângerea unică.
- Logica de server se testează prin SQL în tranzacție cu rollback.
- Higgsfield: generezi pe fundal alb pur (#FFFFFF) și remapezi culoarea în post-procesare.

## 8. Siguranță

- Cheile API și parolele le introduce omul, în platformă. Nu le ceri și nu le scrii în chat.
- Nu creezi rezervări reale, nu suni și nu scrii clienților finali reali fără permisiune explicită.
- Nu modifici un workflow sau o resursă folosită și de alt client fără aprobare.
- Orice schimbare pe un sistem live se anunță înainte și se verifică după.

## 9. Când apare o regulă nouă

Dacă în timpul lucrului apare o regulă care ar trebui să valoreze pentru toți clienții (o preferință de design, o capcană de platformă), o notezi în documentul `standard-propuneri.md` din proiectul de client și îi spui lui Dennis. El decide dacă intră în acest standard.
