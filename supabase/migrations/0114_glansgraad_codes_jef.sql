-- Glansgraad volgens de codes van Jef (Tom 10 dec, TS-06 L86): MAT, GLANS, GST (normale structuur), FST (fijne structuur). Toegepast 10 dec.
update project set glansgraad = case glansgraad when 'STR' then 'GST' when 'FSTR' then 'FST' else glansgraad end where glansgraad in ('STR','FSTR');
update subproject set glansgraad = case glansgraad when 'STR' then 'GST' when 'FSTR' then 'FST' else glansgraad end where glansgraad in ('STR','FSTR');
alter table project drop constraint if exists project_glansgraad_check;
alter table project add constraint project_glansgraad_check check (glansgraad is null or glansgraad in ('MAT','GLANS','GST','FST'));
alter table subproject drop constraint if exists subproject_glansgraad_check;
alter table subproject add constraint subproject_glansgraad_check check (glansgraad is null or glansgraad in ('MAT','GLANS','GST','FST'));
