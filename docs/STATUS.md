# Starea la zi

Se actualizează la fiecare commit, de oricine (regula de aur din `CLAUDE.md`). Tabelul arată starea fiecăruia acum; jurnalul arată tot ce s-a schimbat, cel mai nou sus.

Format pentru jurnal: `- Sâm 11:42 · Cristian · ce s-a schimbat · ce înseamnă pentru ceilalți`

| Om | În lucru | Gata | Urmează | Blocat de |
| --- | --- | --- | --- | --- |
| Dennis | | P2, furnizorul ales | P1, P11, S1-S3, S5 | Cheile, la 09:15 |
| Cristian | M1: schema Supabase (propunere în revizie), apoi workerul | | M2: montajul | |
| Răzvan | | | M4: design în Claude Design; M5: proiect gol online | |
| Iulian | Organizatori, materiale, juriu | | | |

## Jurnal

- Sâm 10:35 · Dennis · pasul 0 al creierului (idee liberă → brief creativ complet, aprobat de om) și decizia Supabase în organizația lui Cristian · Cristian: creezi proiectul la tine și ne inviți; workerul pe Mac-ul de acasă, doar prin interogare
- Sâm 10:30 · Dennis · ghidul pas cu pas pentru avatar și referința de rol internă, în `docs/09-avatar.md` · Răzvan: ecranul Avatar nou devine un ghid (o cerere pe ecran, cameră, verificare, bară de consistență); Cristian: `briefs.cast` primește `role_reference`, `avatar_assets` primește `qc`
- Sâm 10:30 · Cristian · iau M1: schema completă (12 tabele, inclusiv `avatar_assets` și `briefs.cast`), bucket-ul `media`, workerul · migrarea vine după revizie, cu decizia în `docs/DECISIONS.md`
- Sâm 10:25 · Dennis · `docs/09-avatar.md`: protocolul de fotografiere, pachetul de planșe, distribuția „+ Avatar” · Cristian: tabel nou `avatar_assets` și `briefs.cast` (jsonb) în migrare; Răzvan: ecranele Avatare și „+ Avatar” în Brief
- Sâm 10:18 · Dennis · procedura de design și standardul Neurotech integral adăugate în `docs/05*` · Răzvan: designul se face și se aprobă în Claude Design înainte de cod
- Sâm 10:12 · Dennis · repo creat (`Content-Farm-Hackstage`), primul commit cu contextul complet în `docs/` · de acum se scrie cod; fiecare clonează și pornește cu mesajul lui din `docs/00-start.md`
