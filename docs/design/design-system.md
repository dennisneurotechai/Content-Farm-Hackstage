# Design system: Neurotech AI și Content Farm

Pentru prezentări, slide-uri și orice ecran nou. Aplicația Content Farm folosește exact aceleași valori.

## Direcția

Stil Apple: curat și luminos, cu mult aer. Nu arată ca un șablon generic.
- Separăm elementele prin umbre, nu prin chenare sau contururi.
- Forme rotunde peste tot: pastile, carduri cu colțuri mari.
- Fără glow, fără umbre colorate, fără degrade pe butoane.
- Fără emoji, cu diacritice corecte peste tot.

## Culori

| Rol | Hex | Unde |
| --- | --- | --- |
| Navy | `#070B1E` | Text principal, fundaluri închise, slide-uri de copertă |
| Royal blue | `#2E44CE` | Culoarea de accent: butoane principale, linkuri, numere de pas |
| Sky | `#5A9CEE` | Accent secundar: eyebrow-uri, detalii pe fundal închis |
| Fundal | `#F5F5F7` | Fundalul paginii |
| Suprafață | `#FFFFFF` | Carduri |
| Text 2 | `#3A3F4C` | Text secundar |
| Muted | `#5B6170` | Descrieri, etichete |
| Hint | `#7A808E` | Placeholder, note mici |
| Verde (stare) | `#1F9D55` | Gata, online |
| Roșu (stare) | `#C93B22` | Eroare |

Fără cyan. Pe fundal navy, textul e alb, iar textul secundar e `#C9D3F5`.

## Tipografie

- **Font:** SF Pro Display pentru titluri, SF Pro Text pentru text. Dacă nu e disponibil, folosim Inter.
- **Greutăți:** doar 400 (normal) și 600 (semibold). Titlurile mari pot merge la 700.
- **Tracking:** ușor negativ, -0,01em pe text și -0,03em pe titlurile mari.
- **Dimensiuni în aplicație:**
  - H1: 40 px, semibold
  - H2: 17 px, semibold
  - Text: 15–17 px
  - Note: 13 px
- **Titluri:** echilibrate, fără un singur cuvânt rămas pe ultimul rând.

## Forme și suprafețe

- **Butoane și pastile:** complet rotunde (radius 999 px). Toate sunt pline, inclusiv cele secundare.
  - Principal: royal, cu text alb.
  - Secundar: navy la 6% opacitate.
  - Tint: royal la 10% opacitate, cu text royal.
- **Carduri:** albe, radius 24 px, padding 28 px, cu umbra standard.
- **Imagini:** radius 20 px. Pozele de profil sunt mereu rotunde.
- **Umbra standard:** `0 1px 2px rgba(7,11,30,.04), 0 8px 24px rgba(7,11,30,.06)`
- **Umbra ridicată (pop-up):** `0 8px 28px rgba(7,11,30,.14)`
- **Elementul activ:** liquid glass, adică alb translucid (85%) cu umbră fină, nu un fundal plin.
- **Bara de navigare:** pastilă translucidă cu blur de 20 px, lipită sus pe desktop și jos pe mobil.

## Mișcare

- Nimic nu apare din senin: o fereastră se deschide din locul în care s-a dat click.
- Când se deschide un meniu, fundalul se estompează (blur sau întunecare).
- Tranzițiile sunt scurte și fluide (0,15–0,25 s). La apăsare, butonul se micșorează ușor (scale 0,98).

## Pentru slide-uri

- **Coperta:** fundal navy, titlu alb mare (40 pt sau mai mult), eyebrow în sky, scris cu majuscule și spațiat.
- **Slide-urile de conținut:** fundal alb sau `#F5F5F7`, carduri albe cu umbră și numere de pas în cerc royal.
- **Cifrele importante:** în carduri navy, cu numărul mare alb și eticheta mică dedesubt.
- **Imaginile și cadrele video:** cu colțuri rotunjite, fără chenar.
- **Logo:** Neurotech alb pe fundal închis, negru pe fundal deschis. Fișierele sunt în `docs/design/logo/`.

## În cod

Toate valorile de mai sus sunt variabile CSS în `web/src/index.css` (`--navy`, `--royal`, `--sky`, `--bg`, `--surface`, `--shadow` și celelalte). Ecranele aprobate sunt în `docs/design/ecrane/`. Regulile complete de lucru Neurotech sunt în `docs/05b-standard-neurotech-complet.md`.
