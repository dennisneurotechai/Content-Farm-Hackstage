# publish/: publicarea și cifrele (Cristian)

Publică un clip aprobat pe Instagram și TikTok prin Blotato, îi pune link urmărit spre bilete și aduce cifrele înapoi. Funcțiile sunt pure; apelurile reale le fac handlerele `publish.post` și `metrics.collect` din `worker/`.

| Fișier | Rol |
| --- | --- |
| `src/post.ts` | corpul postării pentru Reel și TikTok, cu eticheta AI pe ambele |
| `src/blotato.ts` | clientul Blotato: urcarea fișierului, postarea, starea |
| `src/link.ts` | linkul scurt urmărit, cu UTM, servit de funcția Edge `go` din `supabase/functions/` |
| `src/metrics.ts` | cifrele Blotato transformate în rândul din `public.metrics` |
| `src/constants.ts` | platformele, textele și valorile comune |

```bash
npm install
npm test
```
