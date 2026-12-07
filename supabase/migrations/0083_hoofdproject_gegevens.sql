-- 0083: het hoofdproject (vroeger Volledig project) krijgt dezelfde gegevens als een
-- subproject (Tom 7 dec, TS-06 L52): naast naam en werfadres ook locatie, soort en type.
alter table project
  add column locatie text check (char_length(locatie) <= 200),
  add column soort text check (soort in ('poort','afsluiting','garagepoort','overkapping')),
  add column type text check (char_length(type) <= 120);
