# Feedback UI de la Dennis, sâmbătă 17:22 (pentru Răzvan)

1. **Premiere:** în locul butonului „Exportă pentru Premiere” vine doar logo-ul Adobe Premiere (PNG-ul primit de la Dennis), ca pastilă rotundă. Pe mobil, butoanele de acțiune încap pe un singur rând.
2. **Back:** în locul rândului cu numele paginii anterioare vine un buton de back real (pastilă rotundă cu săgeată, stânga sus, în bara fixă). Pe iOS merge și swipe-ul din margine.
3. **Titluri peste tot, nu tipuri de job:** nicăieri nu mai scrie „Export Premiere”, „montaj”, „trends.scan”. Fiecare rând arată titlul lucrului (titlul clipului sau al episodului), iar sub el acțiunea în română simplă: „Se montează «Planul de pe piept»”, „Scanare trenduri: 20 de clipuri noi”, „Export pentru Premiere: «Barul închis în Argentina»”. Aceeași regulă pe pagina Joburi și în notificări.
4. **Trenduri, redesenat:** sus, trendul cel mai bun ca hero, cu **anteprima clipului** (miniatura din metadate, iar la tap embed-ul TikTok), scorul mare, de ce prinde (o propoziție), clasa (format / trend / personaj) și butonul „Folosește în brief”. Dedesubt, restul în carduri cu miniatură, nu tabel.
5. **Scurtmetraj, durata:** nu 1 / 3 / 5 minute fixe. Un câmp liber cu slider (de la 30 s la 10 min, pas de 15 s) și valoarea scrisă („2 min 15 s”). Cuvântul corect e „durata”, nu „metraj”.
6. **Viteza (prioritar, aplicație premium):**
   - **Avatare:** pipeline-ul face acum miniaturi WebP de ~720 px pentru fiecare imagine de avatar. Drumul miniaturii: același cu al imaginii, cu `_thumb.webp` în loc de extensie (ex. `avatars/selly/sheets/pro_sheet_detail_thumb.webp`). În liste și pe carduri folosește miniatura (cu `onError` → originalul). Originalul 4K se încarcă doar la deschiderea planșei.
   - Pe toate imaginile: `loading="lazy"`, `decoding="async"`, `width` și `height` setate (fără salturi de layout), skeleton gri până se încarcă.
   - Datele: cache în memorie între pagini (React Query sau un store simplu), ca revenirea pe o pagină să fie instantă. Interogările Supabase cer doar coloanele afișate, nu `select *` cu storyboard-uri întregi.
   - Video-urile din liste: `preload="none"` și poster (cadrul de start), nu video încărcat.
7. **Clipuri:** mini-proiectul CC1–CC2 din `03-tasks.md` (grupare pe proiect și moment, „Editat cu AI” la clipping).
