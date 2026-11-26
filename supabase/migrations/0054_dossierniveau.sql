-- 0054 Dossierniveau boven de projecten (Tom 2026-11-26, gratis binnen de
-- maandvergoeding). Eén dossier per klant groepeert de projecten. De offerte,
-- planning, werkbonnen, facturatie, subprojecten en rubrieken blijven op het
-- project; het dossier komt er enkel bij als groepering boven het project.

create sequence if not exists dossier_nummer_reeks start with 7000;

create table dossier (
  id uuid primary key default gen_random_uuid(),
  klant_id uuid not null references klant(id) on delete restrict,
  nummer integer not null default nextval('dossier_nummer_reeks'),
  aangemaakt_op timestamptz not null default now(),
  aangemaakt_door uuid references medewerker(id),
  gewijzigd_op timestamptz not null default now(),
  gewijzigd_door uuid references medewerker(id),
  versie integer not null default 1,
  verwijderd_op timestamptz,
  bewaren_tot date,
  constraint dossier_nummer_uniek unique (nummer)
);
comment on table dossier is
  'Het dossier van een klant: een per klant, groepeert de projecten.';
-- Een per klant, maar een zacht verwijderd dossier mag naast een nieuw bestaan.
create unique index dossier_klant_uniek on dossier (klant_id) where verwijderd_op is null;
grant usage, select on sequence dossier_nummer_reeks to erp_app;

-- Project hangt voortaan onder een dossier en krijgt een eigen naam en volgorde.
alter table project add column dossier_id uuid references dossier(id) on delete restrict;
alter table project add column naam text;
alter table project add column volgnummer integer not null default 0;
comment on column project.naam is 'Naam van het project binnen het dossier, standaard Project 1, Project 2 ... en hernoembaar.';

-- Datamigratie: elke klant met projecten krijgt een dossier; de bestaande
-- projecten komen eronder, geordend op aanmaakdatum als Project 1, Project 2 ...
do $$
declare k record; d uuid; i integer; p record;
begin
  for k in select distinct klant_id from project loop
    insert into dossier (klant_id) values (k.klant_id) returning id into d;
    i := 0;
    for p in select id from project where klant_id = k.klant_id order by aangemaakt_op, nummer loop
      i := i + 1;
      update project set dossier_id = d, volgnummer = i,
        naam = coalesce(naam, 'Project ' || i)
      where id = p.id;
    end loop;
  end loop;
end $$;

alter table project alter column dossier_id set not null;
create index idx_project_dossier on project (dossier_id, volgnummer) where verwijderd_op is null;

create trigger trg_meta_dossier before update on dossier
  for each row execute function bijwerk_metadata();
create trigger trg_audit_dossier after insert or update or delete on dossier
  for each row execute function schrijf_audit();

-- Rechten volgen het domein project, zoals de subprojecten en de rubrieken.
alter table dossier enable row level security;
create policy dossier_select on dossier for select
  using (mag('project','R') and (verwijderd_op is null or mag('project','U')));
create policy dossier_insert on dossier for insert with check (mag('project','C') or mag('project','U'));
create policy dossier_update on dossier for update
  using (mag('project','U')) with check (mag('project','U'));
create policy dossier_delete on dossier for delete using (mag('project','D'));

grant select, insert, update, delete on dossier to erp_app;
