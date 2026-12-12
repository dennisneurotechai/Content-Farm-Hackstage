# Designul aprobat

Desenat în Claude Design (canvasul „Content Farm: ecranele interfeței”, al lui Răzvan) și aprobat de Dennis sâm 12 dec, 11:57. `ecrane/` are sursa fiecărei planșe (`.dc.html`): layoutul, culorile, textele și stările exacte. Codul din `web/` le urmează.

| Planșa | Ecranul | Ruta în `web/` |
| --- | --- | --- |
| `Login.dc.html`, `m-Login.dc.html` | Login echipă | ecranul de intrare |
| `Main.dc.html`, `m-Brief.dc.html` | Brief nou, cu „+ Avatar” | `/briefuri` |
| `Clipuri.dc.html`, `m-Clipuri.dc.html` | Galeria de clipuri și joburile, live | `/clipuri` |
| `Storyboard.dc.html`, `m-Storyboard.dc.html` | Storyboard cu aprobare, model și cost estimat pe cadru | `/briefuri/:id` |
| `Aprobare-mobil.dc.html` | Aprobare clip (aprobă / respinge / modificare prin text) | `/clipuri/:id` |
| `Avatar-ghid.dc.html`, `m-Avatar.dc.html` | Avatar nou, ghidul pas cu pas | `/avatare` |
| `Cifre.dc.html`, `m-Cifre.dc.html` | Cifre | `/cifre` |
| `Logo.dc.html` | Logo-ul; fișierele în `logo/` | |
