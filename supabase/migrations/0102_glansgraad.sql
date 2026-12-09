-- 0102 (Tom 8 dec): glansgraad naast de lakklasse op hoofdproject en subproject.
alter table project add column if not exists glansgraad text check (glansgraad is null or glansgraad in ('MAT','GLANS','STR','FSTR'));
alter table subproject add column if not exists glansgraad text check (glansgraad is null or glansgraad in ('MAT','GLANS','STR','FSTR'));
