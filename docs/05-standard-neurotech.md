# Standardul de lucru Neurotech AI

Versiunea scurtă a standardului intern, pentru oricine lucrează în acest repo.

## Comunicare

- Româna, direct, fără introduceri. Diacritice corecte peste tot, inclusiv în interfață și în cod.
- Livrăm complet. Spunem clar ce nu am putut verifica. Nu raportăm „gata” înainte să fi verificat.
- Nu inventăm cifre, testimoniale sau citate. Dacă nu știm, spunem că nu știm.
- Zero emoji în cod, interfață și produse.
- Nu rezolvăm mai mult decât s-a cerut. Fără soluții supracomplicate.

## Stack

- Frontend: React + Vite + TypeScript.
- Backend: Supabase (Postgres, RLS, edge functions), eu-central-1.
- Hosting: Cloudflare Pages.
- Voce: ElevenLabs.
- Cod: repo GitHub privat, deploy automat la push pe main.
- Lovable nu se folosește.

## Procedura de design (obligatorie, înainte de cod)

1. **Claude Design întâi.** Fiecare ecran, dropdown, filtru și pop-up, plus pașii intermediari ai fiecărui proces, în variantă Desktop și Mobile. Prompt inițial: canvas unic, exact 2 frame-uri alăturate (Desktop 1440 × auto, Mobile 390 × auto), înălțime continuă.
2. **Aprobare.** Dennis aprobă designul. Abia apoi se scrie cod.
3. **Cod.** Înainte să implementezi un ecran, deschizi artboard-ul lui (captura din `docs/design/`), inclusiv pe cel Desktop. Layoutul desktop nu se deduce din cel de mobil.
4. **Verificare.** Testezi în browser real, cu screenshot cu date de test, pe mobil și desktop, înainte să spui că e gata. Pe telefon gândești interacțiunea completă: tastatura iOS, pop-up-urile.
5. **Deploy.** Push pe GitHub, Cloudflare face build. Verifici pe URL-ul live că build-ul chiar s-a terminat.

Textul integral al standardului: `docs/05b-standard-neurotech-complet.md`.

## Design (interfața)

- Direcția: Apple, niciodată Android, niciodată „vibe coded” (șablon generic de carduri și checklisturi).
- Pastile complet rotunjite: butoane 999px, carduri 24px, imagini 20px.
- Separarea se face prin umbră, nu prin contur. Fără carduri cu bandă de accent pe marginea stângă.
- Elementul activ: liquid glass discret (translucid + umbră), nu fundal plin opac.
- Butoanele: toate pline, fără luciu sau degrade. Butonul de adăugare spune ce adaugă („+ Avatar”, nu doar „+”).
- SF Pro, weight 400 și 600, tracking ușor negativ.
- Paleta Neurotech: navy #070B1E, royal blue #2E44CE, sky #5A9CEE. Fără cyan. Fără glow-uri colorate.
- Nicio fereastră nu apare „de nicăieri”: tranziția arată de unde a pornit click-ul. Dropdown-ul deschis estompează restul ecranului.
- Pozele de profil sunt rotunde și nu se decupează prea strâns pe față.

## Reguli obligatorii

- Zoom dezactivat: viewport meta + `touch-action: manipulation` + inputuri de minimum 16px.
- Zero side scrolling: `overflow-x: hidden` pe html și body.
- Filtrele nu stau pe două rânduri; dacă nu încap, devin o iconiță.
- Niciun cuvânt rămas singur pe ultimul rând al unui titlu.
- CTA-ul principal e vizibil fără scroll.

## Supabase

- Înainte de o migrare, inspectezi tabelele existente. Migrările stau în `supabase/migrations/`.
- RLS activ pe tot ce e expus.

## Siguranță

- Cheile API și parolele le introduce omul, în platformă. Nu se scriu în chat și nu intră în repo.
- Orice schimbare pe ceva live se anunță înainte și se verifică după.
