-- 0060 Behandeling per lijn in plaats van per rubriek (Tom 2026-12-06, TS-06
-- sectie 9.9). Voorbehandeling, RAL-code en lakklasse horen bij een lijn van de
-- samenstelling; de band op Afsluitingen en Hekwerk houdt model, materiaal,
-- doorzichtigheid en gewicht. De kolommen van 0059 waren nog niet in gebruik.

alter table projectregel
  add column voorbehandeling text check (voorbehandeling in ('galvaniseren', 'metaliseren', 'beitsen', 'nvt')),
  add column ral_code text check (ral_code is null or length(ral_code) <= 40),
  add column lakklasse text check (lakklasse in ('A', 'B', 'C'));

alter table rubriek_kenmerk
  drop column voorbehandeling,
  drop column ral_code,
  drop column lakklasse;
comment on table rubriek_kenmerk is
  'Model, materiaal, doorzichtigheid en gewicht per rubriek (afsluitingen, hekwerk) en subproject.';
