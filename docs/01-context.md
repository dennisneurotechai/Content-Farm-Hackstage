# Contextul: evenimentul, juriul, regulile, deciziile

## Echipa

| Om | Rol | Ce face |
| --- | --- | --- |
| Dennis Borșos | Căpitan, produs și AI | Fondator Neurotech AI. Pipeline-ul de generare, pitch-ul |
| Cristian Iosub | Backend, infrastructură, securitate | Programare și securitate cibernetică (CyberShield), agenți vocali, experiență de hackathon |
| Răzvan Filote | Interfață, testare, produs | Echipa internă Neurotech |
| Iulian Stoia | Industria evenimentelor | 20 de ani în evenimente și artiști; problemele reale ale domeniului, cifre, întrebările juriului |

Echipa participă ca Neurotech AI, tichet HS-MJR84W. Toate cele 4 locuri sunt confirmate.

## Evenimentul

- **HackStage**, organizat de Global Records, Selly, Beach, Please! și Nibiru. Site: hackstage.ai, regulament: hackstage.ai/rules.
- **Loc:** HALO Events Center, Bulevardul Expoziției, București (lângă Romexpo). Check-in de la 08:00, sâmbătă 12 decembrie.
- **Construcție:** sâmbătă 10:00 → duminică 10:00, non-stop.
- **Demo:** duminică de la 11:00. Maximum 4 minute de prezentare, plus 3 de întrebări. Prezintă doar echipele alese.
- **Premii:** 10.000 €, 3.000 €, 2.000 €. Cei mai buni pot primi oferte de lucru; Global Records poate transforma proiecte în afaceri.
- **Challenge-ul nostru:** „Jackpot”, conținut automat pentru artiști: clipuri în stil UGC pentru artiști și piesele lor, făcute automat pentru TikTok și Instagram. Campania de bilete pentru festival e al doilea caz de utilizare.

## Cum se punctează (art. 6.2)

| Criteriu | Pondere | Ce înseamnă pentru noi |
| --- | --- | --- |
| Impact | 30% | Le crește vânzările de bilete și folosirea pieselor, nu doar vizualizările |
| Funcționalitate | 25% | Merge live, cap-coadă, cu clipuri reale publicate |
| Originalitate | 20% | Tot fluxul într-un loc, de la avatar la postare, cu omul care aprobă |
| Aplicabilitate | 15% | Îl pot folosi de luni, pe artiștii și festivalurile lor |
| Prezentare | 10% | 4 minute, demo-ul ocupă jumătate |

Fiecare din cei 12 jurați dă note de la 1 la 4. O echipă de evaluare trece pe la mese în timpul construcției și alege cine prezintă.

## Regulamentul, punctele care ne privesc

- **Art. 5.2:** tot proiectul se face la eveniment. Ideile, schițele și cercetarea se pot aduce; codul de dinainte nu se poate folosi, nici ca open source. Bibliotecile open-source sunt permise. La predare listăm bibliotecile și tool-urile AI și spunem ce parte e făcută cu AI.
- **Art. 5.3, 9.4:** orice tool AI, pe conturile și banii noștri.
- **Art. 5.5:** predare până duminică la 10:00; un repo privat trebuie să dea acces de citire juriului.
- **Art. 9.1:** fără muzică, imagini, voci, nume sau mărci ale altora fără permisiune, cu excepția materialelor date de organizatori.
- **Art. 9.2:** chip sau voce reale generate cu AI doar pentru artiștii Global Records, doar la eveniment. Orice altă persoană reală e interzisă. Conținutul AI se etichetează.
- **Art. 9.5:** date personale reale doar cu bază legală; în teste, date fictive.
- **Art. 8.4:** proiectul rămâne al nostru. Organizatorul are 12 luni opțiunea să-l licențieze cu 1.000 € brut. Codul scris înainte de eveniment nu intră în opțiune.

## Juriul: ce contează pentru ei

1. **„Human First”** e poziția oficială Global Records: acord explicit și revocabil al creatorilor, plată corectă, transparență; AI-ul face munca repetitivă, decizia artistică rămâne a omului.
2. **Dublura digitală aprobată de artist** e în viziunea lui Lucian Ștefan, cu acord și aprobare. Ce evităm e imaginea folosită fără acord.
3. **Global măsoară succesul pe TikTok în „uses”** (câți oameni își pun piesa în clipurile lor), nu doar în vizualizări. A spus-o Alex Coțofană, Marketing Manager Global și managerul The Motans.
4. **Durerea concretă:** artiștii se opresc din promovat la câteva zile după lansare; conținutul organic planificat bate reclamele și influencerii.
5. **Viteza de iterație** contează (Bălașa, Bible Chat): testare creativă la volum, nu ghicit ce vrea piața.
6. **Trei jurați investesc în echipe:** Bălașa, Iordache, Dan Oros.

Ce schimbă la produs: cifre cu „uses” lângă vizualizări; aprobarea artistului pe fiecare clip; fișă de identitate per artist; campanie planificată pe săptămâni; conținut AI marcat.

Despre Selly: se vede vizionar; caută specialiști; preferă imperfect și puternic; nu promite public ce nu poate ține; vrea să investească mai mult în marketing internațional.

## Ce s-a decis în call-uri

- **2 decembrie:** direcția „Content Farm”. Planul B, agentul vocal pentru fani, e construit de Cristian, dar nu intră în demo. Ticketing-ul lui Iulian e proiect separat; în pitch apare doar ca „ce urmează”.
- **Iulian:** scopul real al organizatorilor e vânzarea de bilete, inclusiv în afara țării. Nibiru angajează pe marketing, TikTok și CTO pentru bilete. Se compară cu Untold și Tomorrowland.
- **Corecturi pentru pitch:** nu spunem că alții „fac doar face swap” (TikTok Symphony are deja avatare); nu spunem că oamenii nu trebuie să-și dea seama că e AI; nu spunem că ticketing-ul one-click nu există nicăieri; cifrele de cost le spunem doar după ce le măsurăm.
- **Diferențiatorul nostru:** fiecare pas se poate face și azi de mână, cu tool-uri separate. Noi le legăm într-un singur flux, de la avatar la postare, automat, mai repede și mai ieftin, cu omul care aprobă și poate edita totul.
- **7 decembrie:** pentru video folosim modele de top prin API; calitatea motorului propriu nu e de nivelul cerut.
- **11 decembrie:** furnizorul unic e ElevenLabs (imagine, video, voce, prin API), mai ieftin decât sursa. Detalii în `docs/06-descoperiri.md`.
- **11 decembrie:** finalul demo-ului e un clip-vedetă cu temă de evadare din închisoare, pentru Beach, Please!, făcut de sistem. Fără elemente de brand din serialul Prison Break.

## Fraze pentru pitch

- „AI-ul face munca repetitivă. Artistul rămâne artist și aprobă tot.”
- „Nu vindem vizualizări. Facem ca oameni reali să folosească piesa și să ajungă la bilet.”
- „Nu știm dinainte ce prinde. De aceea am construit un sistem care află.”
