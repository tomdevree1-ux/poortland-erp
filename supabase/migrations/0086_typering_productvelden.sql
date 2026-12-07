-- 0086: hoofdproject en subproject krijgen de productvelden van de productfiche, zonder
-- gewicht (Tom 7 dec, TS-06 L57): materiaal, breedte, hoogte, diepte en doorzichtigheid.
-- maat_standaard staat erbij maar wordt niet gebruikt (het vinkje Standaard is weg).
alter table subproject
  add column materiaal text check (materiaal in ('staal','aluminium','inox','metaal_hout','metaal_andere','hout_massief')),
  add column breedte_mm integer check (breedte_mm between 1 and 100000),
  add column hoogte_mm integer check (hoogte_mm between 1 and 100000),
  add column diepte_mm integer check (diepte_mm between 1 and 100000),
  add column maat_standaard boolean not null default false,
  add column doorzichtigheid text check (doorzichtigheid in ('d0','d0_25','d25_80','d80_100'));
alter table project
  add column materiaal text check (materiaal in ('staal','aluminium','inox','metaal_hout','metaal_andere','hout_massief')),
  add column breedte_mm integer check (breedte_mm between 1 and 100000),
  add column hoogte_mm integer check (hoogte_mm between 1 and 100000),
  add column diepte_mm integer check (diepte_mm between 1 and 100000),
  add column maat_standaard boolean not null default false,
  add column doorzichtigheid text check (doorzichtigheid in ('d0','d0_25','d25_80','d80_100'));
