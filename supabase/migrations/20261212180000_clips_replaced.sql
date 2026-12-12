-- CC5: clipurile refăcute (încadrare CC3, variante CC4) înlocuiesc variantele vechi ale aceluiași episod.
-- Starea nouă 'replaced': clipul rămâne în storage și în tabel, dar web/ nu-l mai listează (Clipuri, Clipping, Clip filtrează deja).
-- Cine scrie: workerul / Cristian la refacere. Triggerul t_publish nu reacționează (publică doar la 'approved').
alter table clips drop constraint if exists clips_status_check;
alter table clips add constraint clips_status_check
  check (status in ('draft', 'approved', 'rejected', 'replaced'));
