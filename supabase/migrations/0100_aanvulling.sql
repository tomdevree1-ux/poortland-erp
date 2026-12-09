-- 0100 (Tom 8 dec): vrij tekstveld Aanvulling op hoofdproject en subproject, naast de maten.
alter table project add column if not exists aanvulling text check (aanvulling is null or length(aanvulling) <= 200);
alter table subproject add column if not exists aanvulling text check (aanvulling is null or length(aanvulling) <= 200);
