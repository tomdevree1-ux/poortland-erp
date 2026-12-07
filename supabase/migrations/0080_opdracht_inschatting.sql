-- 0080: inschatting bij de opdracht van de plaatsing (Tom 7 dec, TS-06 L48).
-- Jef vult tijdens het opmaken het aantal plaatsers, de geschatte uren werk en het
-- transport in, per project of subproject. Transport is voorlopig vrije tekst.
alter table rubriek_kenmerk
  add column aantal_plaatsers integer check (aantal_plaatsers between 1 and 50),
  add column uren_werk numeric(6,1) check (uren_werk >= 0 and uren_werk <= 9999),
  add column transport text check (char_length(transport) <= 200);
alter table rubriek_kenmerk drop constraint rubriek_kenmerk_rubriek_check;
alter table rubriek_kenmerk add constraint rubriek_kenmerk_rubriek_check
  check (rubriek = any (array['afsluitingen','hekwerk','opdracht']));
