-- 0066 Rubrieken per werksoort (Tom 6 dec, TS-06 L16).
-- Plaatsing: opdracht, hekwerk, automatisering, accessoires, afsluitingen.
-- Herstelling: enkel opdracht. Onderhoud: opdracht en de nieuwe rubriek materialen.

-- Testlijn van dossier 7000 die onder herstelling in hekwerk stond (Tom: verwijderen).
delete from projectregel where werksoort = 'herstelling' and rubriek <> 'opdracht';

alter table projectregel drop constraint projectregel_rubriek_check;
alter table projectregel add constraint projectregel_rubriek_check
  check (rubriek in ('accessoires','afsluitingen','automatisering','hekwerk','opdracht','materialen'));

alter table projectregel add constraint projectregel_rubriek_per_werksoort check (
  (werksoort = 'plaatsing' and rubriek <> 'materialen')
  or (werksoort = 'herstelling' and rubriek = 'opdracht')
  or (werksoort = 'onderhoud' and rubriek in ('opdracht','materialen'))
);
