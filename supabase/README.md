# supabase/: baza de date (Cristian)

Schema proiectului, migrare cu migrare, și funcția Edge a linkurilor urmărite. Toate piesele sistemului comunică doar prin tabelele de aici.

| Ce | Unde |
| --- | --- |
| Schema inițială: brief-uri, scripturi, cadre, clipuri, postări, cifre și coada `jobs` cu funcțiile ei | `migrations/20261212100000_schema_initiala.sql` |
| Schimbările de după, în ordine | restul fișierelor din `migrations/` |
| Redirectul linkului scurt spre bilete, care numără clicurile | `functions/go/` |

Orice schimbare de tabel se scrie întâi în [`docs/DECISIONS.md`](../docs/DECISIONS.md), apoi ca migrare nouă. Migrările aplicate nu se editează.

```bash
# din worker/
npx supabase db push --remote --workdir ..
```
