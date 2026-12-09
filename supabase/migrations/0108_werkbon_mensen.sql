-- 0108 Mensen manueel aan een opdracht toevoegen (Tom 9 dec, TS-06 L79).
-- Een medewerker krijgt een functie (plaatser of technieker); in de planning voeg je per bon techniekers
-- of plaatsers toe, los van of naast de ploeg. Plus een testplaatser en een testtechnieker.

alter table medewerker add column if not exists functie text
  check (functie is null or functie in ('plaatser','technieker'));

-- Namen en functie van alle medewerkers voor keuzelijsten, voor elke rol (medewerker zelf is afgeschermd door RLS).
create or replace function medewerker_lijst()
returns table(id uuid, voornaam text, naam text, is_actief boolean, functie text)
language sql stable security definer set search_path = public as $$
  select id, voornaam, naam, is_actief, functie from medewerker where verwijderd_op is null;
$$;
revoke all on function medewerker_lijst() from public;
grant execute on function medewerker_lijst() to erp_app, authenticated;

create table if not exists werkbon_medewerker (
  werkbon_id uuid not null references werkbon(id) on delete cascade,
  medewerker_id uuid not null references medewerker(id),
  primary key (werkbon_id, medewerker_id)
);
alter table werkbon_medewerker enable row level security;
create policy werkbon_medewerker_select on werkbon_medewerker for select
  using (mag('planning','R') or medewerker_id = huidige_medewerker_id());
create policy werkbon_medewerker_insert on werkbon_medewerker for insert with check (mag('planning','U'));
create policy werkbon_medewerker_delete on werkbon_medewerker for delete using (mag('planning','U'));
grant select, insert, delete on werkbon_medewerker to erp_app;
create trigger trg_audit_werkbon_medewerker after insert or delete on werkbon_medewerker
  for each row execute function schrijf_audit_zonder_id();

-- Testmensen zonder login (Tom 9 dec). Verwijderen of op niet actief zetten voor de livegang.
insert into medewerker (voornaam, naam, email, functie)
select 'Test', 'Plaatser', 'test.plaatser@poortland.test', 'plaatser'
where not exists (select 1 from medewerker where email = 'test.plaatser@poortland.test');
insert into medewerker (voornaam, naam, email, functie)
select 'Test', 'Technieker', 'test.technieker@poortland.test', 'technieker'
where not exists (select 1 from medewerker where email = 'test.technieker@poortland.test');
insert into medewerker_rol (medewerker_id, rol)
select id, 'montage'::rol from medewerker where email in ('test.plaatser@poortland.test','test.technieker@poortland.test')
on conflict do nothing;
