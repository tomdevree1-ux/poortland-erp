-- 0059 Kenmerken per rubriek en subproject (Tom 2026-12-06, gratis binnen de
-- maandvergoeding, TS-06 sectie 9.9). Op de band van Afsluitingen en Hekwerk
-- kies je model, materiaal, doorzichtigheid en gewicht, en via de knop
-- Behandeling de voorbehandeling, RAL-code en lakklasse. Eén rij per project,
-- subproject (leeg = Algemeen) en rubriek.

create table rubriek_kenmerk (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references project(id) on delete restrict,
  subproject_id uuid references subproject(id) on delete cascade,
  rubriek text not null check (rubriek in ('afsluitingen', 'hekwerk')),
  model text,
  materiaal text check (materiaal in ('staal', 'aluminium', 'inox', 'metaal_hout', 'metaal_andere', 'hout_massief')),
  doorzichtigheid text check (doorzichtigheid in ('d0', 'd0_25', 'd25_80', 'd80_100')),
  gewicht text check (gewicht in ('lt20', 'g20_40', 'gt40')),
  voorbehandeling text check (voorbehandeling in ('galvaniseren', 'metaliseren', 'beitsen', 'nvt')),
  ral_code text check (ral_code is null or length(ral_code) <= 40),
  lakklasse text check (lakklasse in ('A', 'B', 'C')),
  aangemaakt_op timestamptz not null default now(),
  aangemaakt_door uuid references medewerker(id),
  gewijzigd_op timestamptz not null default now(),
  gewijzigd_door uuid references medewerker(id),
  versie integer not null default 1,
  verwijderd_op timestamptz,
  bewaren_tot date
);
comment on table rubriek_kenmerk is
  'Model, materiaal, doorzichtigheid, gewicht en behandeling per rubriek (afsluitingen, hekwerk) en subproject.';
comment on column rubriek_kenmerk.materiaal is
  'Nu manueel; later af te leiden uit de artikellijst (Tom 6 dec).';
create unique index rubriek_kenmerk_uniek on rubriek_kenmerk
  (project_id, coalesce(subproject_id, '00000000-0000-0000-0000-000000000000'::uuid), rubriek)
  where verwijderd_op is null;

create trigger trg_meta_rubriek_kenmerk before update on rubriek_kenmerk
  for each row execute function bijwerk_metadata();
create trigger trg_audit_rubriek_kenmerk after insert or update or delete on rubriek_kenmerk
  for each row execute function schrijf_audit();

-- Rechten volgen het domein project, zoals de subprojecten en de regels.
alter table rubriek_kenmerk enable row level security;
create policy rubriek_kenmerk_select on rubriek_kenmerk for select
  using (mag('project','R') and (verwijderd_op is null or mag('project','U')));
create policy rubriek_kenmerk_insert on rubriek_kenmerk for insert with check (mag('project','C') or mag('project','U'));
create policy rubriek_kenmerk_update on rubriek_kenmerk for update
  using (mag('project','U')) with check (mag('project','U'));
create policy rubriek_kenmerk_delete on rubriek_kenmerk for delete using (mag('project','D'));

grant select, insert, update, delete on rubriek_kenmerk to erp_app;
