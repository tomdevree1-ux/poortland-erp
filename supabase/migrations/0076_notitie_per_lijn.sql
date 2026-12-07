-- 0076 Notities per lijn (Tom 7 dec, TS-06 L37). Een journaal per projectregel: wie
-- het project mag zien, mag er een notitie bij schrijven (ook montage op de werf).
-- Notities zijn een logboek: ze worden niet gewijzigd, enkel bijgeschreven.

create table projectregel_notitie (
  id uuid primary key default gen_random_uuid(),
  projectregel_id uuid not null references projectregel(id) on delete cascade,
  tekst text not null check (length(btrim(tekst)) between 1 and 4000),
  aangemaakt_op timestamptz not null default now(),
  aangemaakt_door uuid references medewerker(id),
  gewijzigd_op timestamptz not null default now(),
  gewijzigd_door uuid references medewerker(id),
  versie integer not null default 1,
  verwijderd_op timestamptz,
  bewaren_tot date
);
create index projectregel_notitie_regel_idx on projectregel_notitie (projectregel_id, aangemaakt_op)
  where verwijderd_op is null;

create trigger trg_meta_projectregel_notitie before update on projectregel_notitie
  for each row execute function bijwerk_metadata();
create trigger trg_audit_projectregel_notitie after insert or update or delete on projectregel_notitie
  for each row execute function schrijf_audit();

alter table projectregel_notitie enable row level security;
create policy projectregel_notitie_select on projectregel_notitie for select
  using (mag('project','R') and (verwijderd_op is null or mag('project','U')));
create policy projectregel_notitie_insert on projectregel_notitie for insert with check (mag('project','R'));
create policy projectregel_notitie_update on projectregel_notitie for update
  using (mag('project','U')) with check (mag('project','U'));
create policy projectregel_notitie_delete on projectregel_notitie for delete using (mag('project','D'));

grant select, insert, update, delete on projectregel_notitie to erp_app;
