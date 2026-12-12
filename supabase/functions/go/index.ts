// Funcția Edge „go”: linkul urmărit spre bilet (M3, Cristian).
// GET /functions/v1/go/<code> → notează clicul în public.clicks și redirecționează (302) spre links.target_url.
// Publică (deploy cu --no-verify-jwt): o deschide oricine dă clic în TikTok/Instagram.
// Nu păstrează date personale: nici IP, nici user-agent; doar platforma dedusă din referer.
import { createClient } from 'npm:@supabase/supabase-js@2.120.0';

/** Platforma din referer: tiktok, instagram sau alta. */
export function sourceOf(referer: string | null): string {
  const r = (referer ?? '').toLowerCase();
  if (r.includes('tiktok')) return 'tiktok';
  if (r.includes('instagram') || r.includes('facebook')) return 'instagram';
  return 'alta';
}

/** Codul din ultimul segment al căii; null dacă nu are forma permisă (aceeași ca în migrarea 3). */
export function codeOf(url: string): string | null {
  const last = new URL(url).pathname.split('/').filter(Boolean).pop() ?? '';
  return /^[a-z0-9]{6,16}$/.test(last) ? last : null;
}

Deno.serve(async (req) => {
  const code = codeOf(req.url);
  if (!code) return new Response('Link invalid', { status: 404 });
  // cheia service_role e pusă automat de Supabase în mediul funcției
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data } = await db.from('links').select('target_url').eq('code', code).maybeSingle();
  if (!data) return new Response('Link inexistent', { status: 404 });
  await db.from('clicks').insert({ link_code: code, source: sourceOf(req.headers.get('referer')) });  // eșecul notării nu blochează redirecționarea
  return new Response(null, { status: 302, headers: { Location: data.target_url, 'Cache-Control': 'no-store' } });
});
