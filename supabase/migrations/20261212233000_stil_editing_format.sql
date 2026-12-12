-- Migrarea: stilul de editing pe avatar și formatul brief-ului (cererea lui Dennis, 12 dec 22:45, docs/16-noaptea-fine-tuning.md).
-- avatars.voice_id există deja din migrarea 1; aici se adaugă doar ce lipsește.

-- Stilul de editing învățat din reel-urile artistului (forma în docs/16, secțiunea 2); null = presetul implicit în montaj
alter table avatars add column if not exists edit_style jsonb;

-- Formatul clipului: 'dialogue' (personajele vorbesc în cadru) sau 'voiceover' (o voce peste cadre fără dialog)
alter table briefs add column if not exists format text not null default 'dialogue';
-- Doar cele două valori cunoscute de pipeline/app.py
alter table briefs drop constraint if exists briefs_format_check;
alter table briefs add constraint briefs_format_check check (format in ('dialogue','voiceover'));
