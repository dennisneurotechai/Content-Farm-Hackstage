# Pornirea de sâmbătă: de la zero, fără să pierdem nimic

Codul îl scriem de la zero, la eveniment. Ce am aflat înainte e deja în `docs/` și intră în repo din primul commit: planul, regulile, clipul-vedetă și testele de vineri (`docs/06-descoperiri.md`). Nimeni nu reface testele și nimeni nu redescoperă capcanele.

## 08:00–10:00: fără cod

| Ora | Cine | Ce |
| --- | --- | --- |
| 08:00 | Toți | Check-in la HALO, ne așezăm, Wi-Fi și hotspot verificate |
| 08:15 | Dennis, Iulian | Întrebările către organizatori din `docs/06-descoperiri.md`, punctul 7. Răspunsurile, pe grup |
| 08:15 | Răzvan, Cristian | Citesc `CLAUDE.md`, `docs/02-plan.md`, `docs/03-tasks.md` și `docs/06-descoperiri.md`. Își notează întrebările |
| 09:00 | Toți | 15 minute împreună: fiecare spune cu voce tare ce face între 10:00 și 14:00 și ce primește de la ceilalți |
| 09:15 | Dennis | Cheile, în dashboard-uri, introduse de el: ElevenLabs (permisiunea Image & Video), Anthropic. Plafon de buget |
| 09:15 | Cristian | Proiectul Supabase gol, în eu-central-1, cu toți patru invitați (proiectul gol nu e cod) |
| 09:15 | Răzvan | Proiectul Cloudflare Pages pregătit, fără cod |
| 09:15 | Iulian | Materialele de la organizatori (piese, logo-uri, poze de artiști) într-un folder comun |

## 10:00–10:15: repo-ul

1. **Dennis** creează repo-ul privat `content-farm` pe GitHub și îi invită pe Cristian, Răzvan și Iulian.
2. **Dennis** urcă primul commit: exact conținutul acestui pachet (`CLAUDE.md`, `README.md`, `docs/`). Mesaj: `Context inițial: plan, reguli, descoperiri`.
3. **Toți:** `git clone`, apoi deschid Claude Code în folderul repo-ului și lipesc promptul de start de mai jos.

## Promptul de start pentru Claude-ul fiecăruia

Fiecare înlocuiește `[NUME]` și `[TASK]` și îl lipește la începutul fiecărei sesiuni noi, nu doar prima dată:

```
Sunt [NUME] din echipa Neurotech AI la HackStage. Citește, în ordinea asta: CLAUDE.md, docs/06-descoperiri.md, docs/02-plan.md, docs/DECISIONS.md, jurnalul din docs/STATUS.md și task-urile mele din docs/03-tasks.md. Apoi spune-mi în 5 rânduri ce s-a schimbat de la ultima mea sesiune, ce mă blochează și ce task iau acum. Taskul pe care vreau să-l iau: [TASK].
Reguli fără excepție: scrii doar în folderul meu; orice schimbare se scrie în docs/STATUS.md în același commit (regula de aur); deciziile care îi ating pe alții merg și în docs/DECISIONS.md; commit mic, git pull --rebase, git push imediat; niciodată chei API în fișiere sau în chat.
```

## Cum rămânem sincroni toată ziua

- **Repo-ul e singura sursă de adevăr.** Ce nu e în repo nu există pentru Claude-ul celorlalți. O decizie luată pe WhatsApp sau la masă o scrie în `docs/DECISIONS.md` cel care a luat-o, în 5 minute.
- **Commit la fiecare pas mic**, cu linia din jurnal. Cel puțin o dată la 30 de minute de la fiecare om.
- **Contractele nu se schimbă în tăcere.** Un câmp nou într-un tabel sau un format schimbat: întâi în `docs/DECISIONS.md` și pe grup, abia apoi în cod. Doar Cristian scrie migrări.
- **Sincron de 5 minute la fiecare două ore** (12:00, 14:00, 16:00, 18:00, 20:00, 22:00): fiecare spune ce e gata, ce urmează, ce îl blochează. Dennis actualizează tabelul din `docs/STATUS.md` dacă cineva a uitat.
- **Blocat mai mult de 20 de minute:** scrii în `docs/STATUS.md` la „Blocat de” și spui pe grup. Nu aștepți sincronul.
- **Cheile:** generarea (ElevenLabs, Claude) rulează din `pipeline/`, cu cheile lui Dennis în `.env`-ul lui și în secretele Supabase. Ceilalți nu au nevoie de ele: cer generări scriind rânduri în tabele.

## Cu ce rămâne Dennis în Claude-ul de pe telefon

Discuția asta (proiectul NeuroTech AI Agency) rămâne jurnalul de strategie: pitch, decizii mari, juriu. Tot ce privește codul trăiește în repo. Dacă o decizie de aici schimbă ceva în cod, intră în `docs/DECISIONS.md`.
