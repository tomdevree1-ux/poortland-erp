-- 0099 (Tom 8 dec): de inschatting (aantal mensen, werktijd, transport) ook bij Automatisering,
-- Herstelling en Onderhoud, per (sub)project. Daar zijn het techniekers in plaats van plaatsers.
alter table rubriek_kenmerk drop constraint rubriek_kenmerk_rubriek_check;
alter table rubriek_kenmerk add constraint rubriek_kenmerk_rubriek_check
  check (rubriek = any (array['afsluitingen','hekwerk','opdracht','automatisering','onderhoud','herstelling']));
