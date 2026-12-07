-- 0079: elk project heeft standaard drie plaatsingen (Tom 7 dec).
-- Plaatsing 2 en 3 kon je niet aanvinken zolang er maar een plaatsing bestond.
alter table project alter column lsb_plaatsingen set default 3;
update project set lsb_plaatsingen = 3 where lsb_plaatsingen < 3;
