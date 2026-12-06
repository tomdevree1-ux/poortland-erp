-- 0065 Productfiche per lijn (Tom 2026-12-06, gratis binnen de maandvergoeding, TS-06
-- sectie 9.9). Volgens de productlijst van Jef: model, materiaal, B x H x D of standaard,
-- doorzichtigheid, gewicht, toeleveranciers voor voorbehandeling en lakwerk, leverancier
-- en commentaar. Model, materiaal, doorzichtigheid en gewicht verhuizen zo van de band
-- (rubriek_kenmerk) naar de lijn; voorbehandeling, RAL en lakklasse stonden er al (0060).

alter table projectregel
  add column model text,
  add column materiaal text check (materiaal in ('staal', 'aluminium', 'inox', 'metaal_hout', 'metaal_andere', 'hout_massief')),
  add column breedte_mm integer check (breedte_mm is null or breedte_mm between 1 and 100000),
  add column hoogte_mm integer check (hoogte_mm is null or hoogte_mm between 1 and 100000),
  add column diepte_mm integer check (diepte_mm is null or diepte_mm between 1 and 100000),
  add column maat_standaard boolean not null default false,
  add column doorzichtigheid text check (doorzichtigheid in ('d0', 'd0_25', 'd25_80', 'd80_100')),
  add column gewicht text check (gewicht in ('lt20', 'g20_40', 'gt40')),
  add column toeleverancier_voorbehandeling text,
  add column toeleverancier_lakwerk text,
  add column leverancier text,
  add column commentaar text;
comment on column projectregel.maat_standaard is 'Standaardmaat: geen B x H x D nodig.';
