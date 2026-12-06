-- 0058 Nieuwe opbouw van de offerte (Tom 2026-12-06).
-- Algemeen: offertedatum (standaard vandaag), geldigheid in dagen (geldig_tot =
-- offertedatum + dagen), een opmerking en foto's die mee op de pdf komen.
-- Per lijn: korting als percentage of bedrag; korting_bedrag blijft het
-- toegepaste bedrag waarmee de prijsmotor rekent. De opmerking per lijn is detail.

alter table offerte add column offerte_datum date not null default current_date;
alter table offerte add column opmerking text;
update offerte set offerte_datum = aangemaakt_op::date;

alter table offerteregel add column korting_soort text not null default 'bedrag'
  check (korting_soort in ('bedrag','procent'));
alter table offerteregel add column korting_waarde numeric(12,2) not null default 0
  check (korting_waarde >= 0);
update offerteregel set korting_waarde = korting_bedrag;

create table offerte_bijlage (
  id uuid primary key default gen_random_uuid(),
  offerte_id uuid not null references offerte(id) on delete cascade,
  volgnummer integer not null default 0,
  bestandsnaam text not null,
  content_type text not null,
  bestand_pad text not null,
  aangemaakt_op timestamptz not null default now(),
  aangemaakt_door uuid references medewerker(id),
  gewijzigd_op timestamptz not null default now(),
  gewijzigd_door uuid references medewerker(id),
  versie integer not null default 1,
  verwijderd_op timestamptz,
  bewaren_tot date
);
create index idx_offerte_bijlage_offerte on offerte_bijlage (offerte_id);
create trigger trg_meta_offerte_bijlage before update on offerte_bijlage
  for each row execute function bijwerk_metadata();
create trigger trg_audit_offerte_bijlage after insert or update or delete on offerte_bijlage
  for each row execute function schrijf_audit();
alter table offerte_bijlage enable row level security;
create policy offerte_bijlage_select on offerte_bijlage for select
  using (mag('offerte','R') and (verwijderd_op is null or mag('offerte','U')));
create policy offerte_bijlage_insert on offerte_bijlage for insert with check (mag('offerte','C') or mag('offerte','U'));
create policy offerte_bijlage_update on offerte_bijlage for update using (mag('offerte','U')) with check (mag('offerte','U'));
create policy offerte_bijlage_delete on offerte_bijlage for delete using (mag('offerte','U') or mag('offerte','D'));
grant select, insert, update, delete on offerte_bijlage to erp_app;
