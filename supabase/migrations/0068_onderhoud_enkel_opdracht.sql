-- 0068 Onderhoud enkel opdracht (Tom 6 dec, TS-06 L21). De rubriek materialen uit 0066
-- vervalt weer: herstelling en onderhoud hebben enkel opdracht.
delete from projectregel where rubriek = 'materialen';
alter table projectregel drop constraint projectregel_rubriek_per_werksoort;
alter table projectregel add constraint projectregel_rubriek_per_werksoort check (
  (werksoort = 'plaatsing') or (werksoort in ('herstelling','onderhoud') and rubriek = 'opdracht')
);
alter table projectregel drop constraint projectregel_rubriek_check;
alter table projectregel add constraint projectregel_rubriek_check
  check (rubriek in ('accessoires','afsluitingen','automatisering','hekwerk','opdracht'));
