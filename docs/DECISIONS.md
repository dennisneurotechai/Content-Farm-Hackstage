# Decizii

Orice decizie care îi atinge pe ceilalți: ce s-a decis, de ce, cine, când. Cea mai nouă sus.

| Când | Decizia | De ce | Cine |
| --- | --- | --- | --- |
| Sâm 12 dec, 10:30 | Pasul 0 al creierului: ideea scrisă liber de om e transformată de Claude Opus 5.5 într-un brief creativ complet, aprobat de om; prompturile tehnice le scrie sistemul | Omul nu trebuie să știe prompt engineering | Dennis |
| Sâm 12 dec, 10:30 | Supabase: proiect nou în organizația lui Cristian (nu în a Neurotech), cu Dennis și Răzvan invitați. Workerul rulează pe Mac-ul de acasă al lui Cristian, doar cu conexiuni de ieșire (preia joburile prin interogare, fără webhook-uri spre el) | Acces complet pentru Cristian, fără acces la celelalte proiecte Neurotech; Mac-ul de acasă nu e expus pe internet | Dennis, Cristian |
| Sâm 12 dec, 10:26 | Crearea avatarului e un ghid pas cu pas: o cerere de poză pe ecran, verificare automată, Claude cere detaliile care lipsesc, bara de consistență. În distribuție, câmp `role_reference` (ex. „ca Michael Scofield”), doar intern, niciodată publicat. `avatar_assets` primește `qc` | Consistență maximă cu efort minim pentru om; regula 9.1 | Dennis |
| Sâm 12 dec, 10:21 | Avatarul: fotografiere ghidată (corp, față din toate unghiurile, expresii, mâini, tatuaje) → pachet de planșe (generală + detalii), generat pe GPU-ul nostru cu Qwen-Image-Edit; în brief, distribuție „+ Avatar” cu rol și prezență. Tabel nou `avatar_assets`, `briefs.cast` în loc de `avatar_ids[]` | Consistență completă a personajului în fiecare cadru; cost aproape zero | Dennis |
| Sâm 12 dec, 07:05 | Modelul video final se alege în prima oră dintre Kling 4, Seedance 2.5 și Veo 3.1, pe primul cadru cu replică în română. Kling 4 înlocuiește Kling 3 Pro; Wan 3.0 nu intră (închis, nu e în ElevenLabs) | Kling 4 are lip-sync mai bun și referințe multiple; româna nu e pe lista oficială, deci decide testul | Dennis |
| Sâm 12 dec, 06:40 | Motorul nostru de imagini (Z-Image pe Modal) intră în sistem din prima oră: rescris la 10:00 în `engine/`, după `docs/07-motor-imagini.md`; ia joburile din `jobs` (`provider='engine'`) | Imagini la câțiva cenți în loc de 0,18 $; e semi-gata; codul vechi nu se aduce (5.2) | Dennis |
| Vin 11 dec | ElevenLabs API e furnizorul unic pentru imagine, video și voce; fal.ai iese, Higgsfield rămâne rezervă | Are API, e mai ieftin decât sursa, creditele sunt deja plătite | Dennis |
| Vin 11 dec | `aspect_ratio` 9:16 trimis mereu ca parametru; orice cadru cu personaj pornește de la planșa lui | Testele au ieșit orizontale și cu personaje diferite între cadre | Dennis |
| Vin 11 dec | Clipul-vedetă se face la eveniment, prin sistem | N-a fost finalizat înainte; e și dovada că sistemul merge | Dennis |
| Vin 11 dec | Repo-ul se creează sâmbătă la 10:00, ca istoricul să arate clar că totul e făcut la eveniment | Regula 5.2 | Dennis |
| Vin 11 dec | Fiecare mișcare a oricui se scrie în context în același commit (regula de aur) | Toți trei lucrăm sincron, cu Claude-uri diferite | Dennis |
| Vin 11 dec | Repo-ul GitHub e sursa unică de adevăr; fiecare lucrează cu Claude-ul lui, din același `CLAUDE.md` | Nu toți sunt în planul Claude Team al Neurotech | Dennis |
| Vin 11 dec | Fiecare scrie doar în folderul lui; părțile comunică prin tabelele Supabase | Lucru în paralel fără conflicte | Dennis |
| Vin 11 dec | Vocea: sunet nativ din modelul video, apoi Voice Changer ElevenLabs spre vocea avatarului | Păstrează buzele sincronizate și vocea constantă | Dennis, Cristian |
| Vin 11 dec | Publicarea: modul propriu; Instagram direct, TikTok prin Blotato până la auditul TikTok | TikTok permite doar postări private fără audit | Dennis |
| Vin 11 dec | Clipul-vedetă: evadare din închisoare pentru Beach, Please!, fără nimic din brandul Prison Break | Regulile 9.1 și 9.2 | Dennis |
| Mie 2 dec | Direcția: Content Farm. Ticketing-ul doar ca „ce urmează” | Call-ul de echipă #2 | Echipa |
