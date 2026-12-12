# Designul aprobat

Desenat în Claude Design (canvasul „Content Farm: ecranele interfeței”, pe contul Neurotech al lui Răzvan: https://claude.ai/artifact/T1UrQdUTD6EL2ZR9KFwP1n) și aprobat de Dennis sâm 12 dec, 11:57. `ecrane/` are sursa fiecărei planșe (`.dc.html`): layoutul, culorile, textele și stările exacte. Codul din `web/` le urmează.

| Planșa | Ecranul | Ruta în `web/` |
| --- | --- | --- |
| `Login.dc.html`, `m-Login.dc.html` | Login echipă | ecranul de intrare |
| `Main.dc.html`, `m-Brief.dc.html` | Brief nou, cu „+ Avatar” | `/briefuri/nou` |
| `Clipuri.dc.html`, `m-Clipuri.dc.html` | Galeria de clipuri și joburile, live | `/clipuri` |
| `Storyboard.dc.html`, `m-Storyboard.dc.html` | Storyboard: aprobare pe cadre, apoi „Aprobă storyboard-ul” (`scripts.status = approved`); pe cadru `shot.route` (model, rezoluție, cost), tăietura, calitate ciornă / final | `/briefuri/:id` |
| `Aprobare-mobil.dc.html` | Aprobare clip (aprobă / respinge / modificare prin text) | `/clipuri/:id` |
| `Avatar-ghid.dc.html`, `m-Avatar.dc.html` | Avatar nou, ghidul pas cu pas | `/avatare` |
| `Cifre.dc.html`, `m-Cifre.dc.html` | Cifre | `/cifre` |
| `BriefCreativ.dc.html`, `m-BriefCreativ.dc.html` | Brief creativ de aprobat (pasul 0: întrebare, corectură în cuvinte simple) | `/briefuri/:id/creativ` |
| `Clip.dc.html`, `m-Clip.dc.html` | Clipul: variante A/B/C, modificare prin text, istoric, export Premiere, publicare | `/clipuri/:id` |
| `Avatare.dc.html`, `m-Avatare.dc.html` | Biblioteca de avatare, cu consistența și vocea | `/avatare` |
| `Avatar-start.dc.html`, `m-Avatar-start.dc.html` | Avatar nou, pasul 1: nume, inventat sau real, acordul (regula 9.2) | `/avatare/nou` |
| `Documentare.dc.html`, `m-Documentare.dc.html` | Fișa de referințe și alegerea formatului de trend | `/briefuri/:id/documentare` |
| `Publicare.dc.html`, `m-Publicare.dc.html` | Publicare: platforme, descriere, link urmărit, postări cu status | `/clipuri/:id/publicare` |
| `Stari.dc.html`, `m-Stari.dc.html` | Stările: gol, încărcare, fără legătură, job eșuat, sesiune expirată, buget | toate |
| `Notificari.dc.html`, `m-Notificari.dc.html` | Centrul de notificări și mesajele scurte (toast) | clopoțelul din bara de sus |
| `Popupuri.dc.html`, `m-Popupuri.dc.html` | Confirmări: respinge, pornește producția, export, șterge (pe mobil, de jos) | |
| `Dropdownuri.dc.html`, `m-Dropdownuri.dc.html` | Modelul pe cadru cu cost, filtrul, meniul contului, alegerea avatarului | |
| `Tabele.dc.html`, `m-Tabele.dc.html` | Joburile (sortare, filtru, pagini) și costul pe clip, cu totaluri; pe mobil, liste | `/cifre` |
| `Secundare.dc.html`, `m-Secundare.dc.html` | Setări (echipă, conturi, buget, notificări) și detaliul unui job | `/setari` |
| `Briefuri.dc.html`, `m-Briefuri.dc.html` | Lista brief-urilor, cu statusul din pipeline (new, scripting, scripted, failed) și al scriptului | `/briefuri` |
| `Avatar-fisa.dc.html`, `m-Avatar-fisa.dc.html` | Fișa unui avatar: planșele aprobate, vocea, acordul | `/avatare/:id` |
| `m-Avatar-planse.dc.html`, `m-Avatar-voce.dc.html` | Ghidul de avatar pe mobil: planșele una câte una (Aprobă / Refă) și înregistrarea vocii | `/avatare/nou` |
| `Trenduri.dc.html`, `m-Trenduri.dc.html` | Trenduri / Internet Intelligence: sunete, formate, hook-uri cu sursa, recomandate pentru brief (feedback Dennis 16) | `/trenduri` |
| `Clipping.dc.html`, `m-Clipping.dc.html` | Clipping din emisiuni: link YouTube sau fișier, drepturile bifate, stilul subtitrărilor, pașii, momentele de aprobat (K1, feedback 17) | `/clipping` |
| `Scurtmetraj.dc.html`, `m-Scurtmetraj.dc.html` | Scurtmetraj AI: povestea, durata, distribuția, actele cu scenele lor, costul (feedback 18) | `/scurtmetraj` |
| `Setari.dc.html`, `m-Setari.dc.html` | Setări complete: cont, echipă, conturi, buget, modele, notificări, reguli; pe mobil, listă cu pagini secundare (feedback 19) | `/setari` |
| `a-*.dc.html` | Ecranele de mobil la 360 px (Android compact), pentru testul de încadrare | |
| `Logo.dc.html` | Logo-ul (F-ul în mișcare); fișierele în `logo/` | |

Mobil: ecranele `m-*` sunt fluide (iau lățimea telefonului, minim 320 px), testate în Chrome la 360 px sâm 12 dec, 12:10. Font: doar SF Pro (`'SF Pro Text', 'SF Pro Display', 'SF Pro', -apple-system, BlinkMacSystemFont, sans-serif`).

Ecranele noi de mobil (`m-BriefCreativ` … `m-Secundare`) sunt desenate direct la 360 px și verificate în Chrome sâm 12 dec, 12:30.

Actualizat sâm 12 dec, după commiturile de la 12:45–15:10: fără Kling (cadrele simple pe Seedance 2 Fast; costul lui apare ca [$] până îl fixează Dennis), publicarea Instagram + TikTok prin Blotato cu textul din `storyboard.caption`, exportul Premiere ca ZIP (`montage.export_xml`).
