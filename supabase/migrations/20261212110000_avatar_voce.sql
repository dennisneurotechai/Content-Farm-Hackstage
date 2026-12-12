-- Migrarea 2: vocea în avatar (decizia lui Dennis, sâm 12 dec 10:54, docs/09-avatar.md).
-- avatar_assets.kind primește 'voice_source' (înregistrările originale) și 'voice_sample'
-- (mostra curată de 10–20 s trimisă ca reference_audios la Seedance).
alter table avatar_assets drop constraint avatar_assets_kind_check;
alter table avatar_assets add constraint avatar_assets_kind_check check (kind in (
  'source_photo','sheet_general','sheet_face','sheet_expressions','sheet_hands','sheet_detail','outfit',
  'voice_source','voice_sample'));
