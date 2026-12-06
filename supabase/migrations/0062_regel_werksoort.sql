-- 0062 Lijnen per werksoort (Tom 2026-12-06, TS-06 sectie 9.10). Plaatsing,
-- herstelling en onderhoud hebben elk dezelfde opbouw met rubrieken maar hun eigen
-- lijnen. Bestaande lijnen horen bij de plaatsing.

alter table projectregel add column werksoort text not null default 'plaatsing'
  check (werksoort in ('plaatsing', 'herstelling', 'onderhoud'));
comment on column projectregel.werksoort is
  'Bij welk werk de lijn hoort: plaatsing, herstelling of onderhoud (tegels op het dossier).';
