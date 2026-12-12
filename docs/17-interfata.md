# Interfața: șablonul unic (12 dec, 23:59, cererea lui Cristian: „fă o interfață profesionistă”)

Problema de rezolvat: fiecare pagină avea alt antet, butoane de creare dublate, rânduri de filtre stivuite („dungi orizontale”), legături înapoi ascunse sau atârnate în afara containerului. De acum, toate paginile urmează regulile de mai jos. Ce nu e aici urmează `docs/05-standard-neurotech.md` (stil Apple, pastile, umbre în loc de chenare, fără emoji, diacritice corecte).

## 1. Cadrul (îl face `Shell.tsx`, nu paginile)

- Un singur container: maximum 1200 px, margini de 40 px pe desktop și 16 px pe telefon. Conținutul barei de sus stă în același container.
- Bara de sus: logo, meniul (Brief-uri, Clipuri, Trenduri, Avatare, Cifre), „+ Creează”, notificări, contul. Pe telefon: logo, „+”, notificări, contul; meniul e bara de jos.
- „+ Creează” e **singurul** loc de creare: clip dintr-o idee, clipuri dintr-o emisiune, scurtmetraj, avatar nou. Paginile nu au butoane „+ …” în antet. Ecranul gol al unei liste poate avea un singur buton spre crearea ei.
- Înapoi: legătura „‹ Părinte” de deasupra titlului, pusă de `Shell.tsx` pe orice pagină de detaliu. Paginile nu își fac propria legătură.

## 2. Antetul: `components/PageHeader.tsx`, pe fiecare pagină

`<PageHeader title subtitle? meta? tabs? actions? />`

- `title`: numele paginii sau al obiectului. Fără ghilimele decorative în plus.
- `subtitle`: o singură propoziție, ce faci pe pagina asta. Apare doar pe desktop.
- `meta`: rândul mic de stare (pastila de stare, data, costul). Apare și pe telefon.
- `tabs`: filele secțiunii (ex. Trenduri | Documentare), cu `.seg` și `NavLink`.
- `actions`: acțiunile pe obiectul din pagină (Aprobă, Respinge, Pornește, Folosește în brief). Cel mult două; principalul (`btn-primary`) ultimul, în dreapta. Niciodată „+ Creează …”.

## 3. Bara de control: `components/Toolbar.tsx`, doar pe paginile-listă

- **Un singur rând** între antet și conținut: căutarea în stânga (`search`, `onSearch`, `placeholder`), filtrele în dreapta (`FilterBar`, meniuri).
- Mai mult de 3–4 opțiuni de filtrare sau două grupuri de filtre: intră într-un meniu „Filtre”, nu în încă un rând de pastile.
- Pe telefon: căutarea ocupă rândul, filtrele sunt butoane compacte lângă ea. Zero derulare laterală.
- Nicio altă bandă orizontală (rânduri de pastile, file suplimentare, rezumate pe un rând) între antet și conținut.

## 4. Conținutul

- **Liste de obiecte:** carduri în grilă, toate cu aceeași înălțime pe rând (`align-items: stretch`, titlul pe cel mult 2 rânduri cu loc rezervat, rândul de jos lipit de bază). Sau un singur card cu tabel (`.table`), cu varianta pe telefon (`.row-line`).
- **Pagini de detaliu și formulare:** coloana principală + o coloană laterală de 320 px (context, pași, metadate). Pe telefon coloana laterală trece sub cea principală, nu deasupra.
- **Ecranul gol:** un card centrat: iconiță în bulă, un titlu, o propoziție, cel mult un buton.
- **Spațiere:** grila de 8 px; între carduri 16 px, între secțiuni 24–32 px. Fără `margin` și `padding` inline unde există o clasă.
- **Tipografie:** h1 34 px (26 pe telefon), h2 20 px, text 15–16 px, etichete 13 px `--muted`. Un singur titlu h1 pe pagină.
- **Culori:** doar tokenii din `index.css` (`--navy`, `--royal`, `--sky`, `--bg`, `--surface`, `--text`, `--text-2`, `--muted`, `--hint`). Pastilele de stare: verde gata, albastru în lucru, chihlimbar de aprobat, roșu eșuat, gri neutru.

## 5. Textele

- Română simplă, cu diacritice. Fără termeni interni pe ecran (nume de tabele, id-uri, „job” unde „pasul” spune la fel), fără englezisme unde există cuvânt.
- Butoanele spun acțiunea („Aprobă clipul”, „Pornește”), nu „OK” sau „Trimite”.

## 6. CSS

- Ce e comun tuturor paginilor stă în `web/src/index.css` (îl schimbă doar cine ține șablonul).
- Ce ține de un grup de pagini stă în `web/src/styles/<grup>.css`, importat din pagină. Fără reguli `!important`.

## 7. Verificarea înainte de push

Fiecare pagină se verifică în browser la 1440 × 900 și la 390 × 844, logat, cu date reale: antetul după regula 2, cel mult un rând de control, carduri egale, nimic tăiat sau ieșit din container, zero erori în consolă. `npm run build` trebuie să treacă.
