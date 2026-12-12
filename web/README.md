# web/ — interfața Content Farm

Proprietar: Răzvan. React + Vite + TypeScript, Supabase, Cloudflare Pages.

## Local

```
cp .env.example .env.local   # completezi URL-ul și cheia anon Supabase (le dă Dennis)
npm install
npm run dev
```

## Cloudflare Pages

- Root directory: `web`
- Build command: `npm run build`
- Output directory: `dist`
- Variabile: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (le introduce Dennis în dashboard)
- `public/_redirects` trimite toate rutele la `index.html` (SPA).

## Rute

`/avatare`, `/briefuri`, `/clipuri`, `/cifre`. Ecranele reale se implementează după aprobarea designului; captura fiecărui ecran e în `docs/design/`.
