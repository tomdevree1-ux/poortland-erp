-- 0063 Poorttype op de band van Hekwerk (Tom 2026-12-06, TS-06 sectie 9.9). De vijf
-- poorttypes uit "Poortland de bomen" waarop de prijslijst rekent: EV enkele vleugel,
-- DV dubbele vleugel, ESR schuifpoort op rail, ESV schuifpoort vrijdragend, VH vast hekwerk.

alter table rubriek_kenmerk add column poorttype text
  check (poorttype in ('EV', 'DV', 'ESR', 'ESV', 'VH'));
comment on column rubriek_kenmerk.poorttype is
  'Poorttype van de prijslijst: EV, DV, ESR, ESV of VH.';
