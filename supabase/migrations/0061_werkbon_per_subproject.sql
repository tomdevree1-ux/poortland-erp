-- 0061 Plaatsing, herstelling en onderhoud per subproject (Tom 2026-12-06, gratis
-- binnen de maandvergoeding, TS-06 sectie 9.10). Een werkbon kan bij een subproject
-- horen; leeg betekent het hele project (Algemeen). Bestaande bonnen blijven leeg.

alter table werkbon add column subproject_id uuid references subproject(id) on delete set null;
comment on column werkbon.subproject_id is
  'Subproject waarvoor de bon geldt (poort oprit, poort tuin); leeg = het hele project.';
create index idx_werkbon_subproject on werkbon (subproject_id) where subproject_id is not null;
