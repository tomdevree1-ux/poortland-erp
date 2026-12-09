-- 0106 (Tom 9 dec, TS-18): tijdsregistratie. Klokmomenten op de minuut, roosters, correcties met reden,
-- afwezigheden met verlofteller en eigen feestdagen. Wettelijke feestdagen rekent de backend zelf uit.
alter table medewerker add column if not exists tijd_start date;
create table if not exists tijd_rooster (
  id uuid primary key default gen_random_uuid(),
  naam text not null check (length(naam) between 1 and 80),
  type text not null default 'vast' check (type in ('vast','glijdend')),
  -- zeven dagen, maandag eerst: {"begin":"08:00","einde":"16:30"} of null (geen werkdag)
  dagen jsonb not null check (jsonb_typeof(dagen) = 'array' and jsonb_array_length(dagen) = 7),
  aangemaakt_op timestamptz not null default now(),
  aangemaakt_door uuid,
  gewijzigd_op timestamptz not null default now(),
  gewijzigd_door uuid,
  versie integer not null default 1,
  verwijderd_op timestamptz,
  bewaren_tot date
);
alter table tijd_rooster enable row level security;
create policy tijd_rooster_select on tijd_rooster for select using (mag('tijd','R'));
create policy tijd_rooster_insert on tijd_rooster for insert with check (mag('tijd','C'));
create policy tijd_rooster_update on tijd_rooster for update using (mag('tijd','U')) with check (mag('tijd','U'));
grant select, insert, update on tijd_rooster to erp_app;
create trigger trg_audit_tijd_rooster after insert or delete or update on tijd_rooster for each row execute function schrijf_audit();
create trigger trg_meta_tijd_rooster before update on tijd_rooster for each row execute function bijwerk_metadata();
create table if not exists tijd_medewerker_rooster (
  id uuid primary key default gen_random_uuid(),
  medewerker_id uuid not null references medewerker(id),
  rooster_id uuid not null references tijd_rooster(id),
  geldig_vanaf date not null,
  aangemaakt_op timestamptz not null default now(),
  aangemaakt_door uuid,
  gewijzigd_op timestamptz not null default now(),
  gewijzigd_door uuid,
  versie integer not null default 1,
  verwijderd_op timestamptz,
  bewaren_tot date
);
alter table tijd_medewerker_rooster enable row level security;
create policy tijd_medewerker_rooster_select on tijd_medewerker_rooster for select using (mag('tijd','R'));
create policy tijd_medewerker_rooster_insert on tijd_medewerker_rooster for insert with check (mag('tijd','C'));
create policy tijd_medewerker_rooster_update on tijd_medewerker_rooster for update using (mag('tijd','U')) with check (mag('tijd','U'));
grant select, insert, update on tijd_medewerker_rooster to erp_app;
create trigger trg_audit_tijd_medewerker_rooster after insert or delete or update on tijd_medewerker_rooster for each row execute function schrijf_audit();
create trigger trg_meta_tijd_medewerker_rooster before update on tijd_medewerker_rooster for each row execute function bijwerk_metadata();
create table if not exists tijd_moment (
  id uuid primary key default gen_random_uuid(),
  medewerker_id uuid not null references medewerker(id),
  soort text not null check (soort in ('in','uit')),
  tijdstip timestamptz not null check (date_trunc('minute', tijdstip) = tijdstip),
  bron text not null default 'klok' check (bron in ('klok','correctie')),
  actief boolean not null default true,
  aangemaakt_op timestamptz not null default now(),
  aangemaakt_door uuid,
  gewijzigd_op timestamptz not null default now(),
  gewijzigd_door uuid,
  versie integer not null default 1,
  verwijderd_op timestamptz,
  bewaren_tot date
);
alter table tijd_moment enable row level security;
create policy tijd_moment_select on tijd_moment for select using (mag('tijd','R'));
create policy tijd_moment_insert on tijd_moment for insert with check (mag('tijd','C'));
create policy tijd_moment_update on tijd_moment for update using (mag('tijd','U')) with check (mag('tijd','U'));
grant select, insert, update on tijd_moment to erp_app;
create trigger trg_audit_tijd_moment after insert or delete or update on tijd_moment for each row execute function schrijf_audit();
create trigger trg_meta_tijd_moment before update on tijd_moment for each row execute function bijwerk_metadata();
create table if not exists tijd_correctie (
  id uuid primary key default gen_random_uuid(),
  medewerker_id uuid not null references medewerker(id),
  datum date not null,
  wat text not null check (wat in ('in_toevoegen','uit_toevoegen','wijzigen','vervallen')),
  oud_moment_id uuid references tijd_moment(id),
  nieuw_moment_id uuid references tijd_moment(id),
  reden text not null check (length(trim(reden)) >= 5 and length(reden) <= 500),
  aangemaakt_op timestamptz not null default now(),
  aangemaakt_door uuid,
  gewijzigd_op timestamptz not null default now(),
  gewijzigd_door uuid,
  versie integer not null default 1,
  verwijderd_op timestamptz,
  bewaren_tot date
);
alter table tijd_correctie enable row level security;
create policy tijd_correctie_select on tijd_correctie for select using (mag('tijd','R'));
create policy tijd_correctie_insert on tijd_correctie for insert with check (mag('tijd','C'));
create policy tijd_correctie_update on tijd_correctie for update using (mag('tijd','U')) with check (mag('tijd','U'));
grant select, insert, update on tijd_correctie to erp_app;
create trigger trg_audit_tijd_correctie after insert or delete or update on tijd_correctie for each row execute function schrijf_audit();
create trigger trg_meta_tijd_correctie before update on tijd_correctie for each row execute function bijwerk_metadata();
create table if not exists tijd_afwezigheid (
  id uuid primary key default gen_random_uuid(),
  medewerker_id uuid not null references medewerker(id),
  type text not null check (type in ('vakantie','recuperatie','ziekte','onbetaald')),
  van date not null,
  tot date not null,
  deel text not null default 'dag' check (deel in ('dag','vm','nm')),
  notitie text check (notitie is null or length(notitie) <= 500),
  status text not null check (status in ('aangevraagd','goedgekeurd','afgewezen','geannuleerd','gemeld')),
  reden_afwijzing text check (reden_afwijzing is null or length(reden_afwijzing) <= 500),
  beslist_door uuid,
  beslist_op timestamptz,
  check (tot >= van),
  check (deel = 'dag' or van = tot),
  aangemaakt_op timestamptz not null default now(),
  aangemaakt_door uuid,
  gewijzigd_op timestamptz not null default now(),
  gewijzigd_door uuid,
  versie integer not null default 1,
  verwijderd_op timestamptz,
  bewaren_tot date
);
alter table tijd_afwezigheid enable row level security;
create policy tijd_afwezigheid_select on tijd_afwezigheid for select using (mag('tijd','R'));
create policy tijd_afwezigheid_insert on tijd_afwezigheid for insert with check (mag('tijd','C'));
create policy tijd_afwezigheid_update on tijd_afwezigheid for update using (mag('tijd','U')) with check (mag('tijd','U'));
grant select, insert, update on tijd_afwezigheid to erp_app;
create trigger trg_audit_tijd_afwezigheid after insert or delete or update on tijd_afwezigheid for each row execute function schrijf_audit();
create trigger trg_meta_tijd_afwezigheid before update on tijd_afwezigheid for each row execute function bijwerk_metadata();
create table if not exists tijd_verlofteller (
  id uuid primary key default gen_random_uuid(),
  medewerker_id uuid not null references medewerker(id),
  jaar integer not null check (jaar between 2020 and 2100),
  dagen numeric(5,1) not null check (dagen >= 0 and dagen <= 100),
  aangemaakt_op timestamptz not null default now(),
  aangemaakt_door uuid,
  gewijzigd_op timestamptz not null default now(),
  gewijzigd_door uuid,
  versie integer not null default 1,
  verwijderd_op timestamptz,
  bewaren_tot date
);
alter table tijd_verlofteller enable row level security;
create policy tijd_verlofteller_select on tijd_verlofteller for select using (mag('tijd','R'));
create policy tijd_verlofteller_insert on tijd_verlofteller for insert with check (mag('tijd','C'));
create policy tijd_verlofteller_update on tijd_verlofteller for update using (mag('tijd','U')) with check (mag('tijd','U'));
grant select, insert, update on tijd_verlofteller to erp_app;
create trigger trg_audit_tijd_verlofteller after insert or delete or update on tijd_verlofteller for each row execute function schrijf_audit();
create trigger trg_meta_tijd_verlofteller before update on tijd_verlofteller for each row execute function bijwerk_metadata();
create table if not exists tijd_feestdag (
  id uuid primary key default gen_random_uuid(),
  datum date not null,
  naam text not null check (length(naam) between 1 and 80),
  soort text not null default 'feestdag' check (soort in ('feestdag','collectieve_vakantie')),
  aangemaakt_op timestamptz not null default now(),
  aangemaakt_door uuid,
  gewijzigd_op timestamptz not null default now(),
  gewijzigd_door uuid,
  versie integer not null default 1,
  verwijderd_op timestamptz,
  bewaren_tot date
);
alter table tijd_feestdag enable row level security;
create policy tijd_feestdag_select on tijd_feestdag for select using (mag('tijd','R'));
create policy tijd_feestdag_insert on tijd_feestdag for insert with check (mag('tijd','C'));
create policy tijd_feestdag_update on tijd_feestdag for update using (mag('tijd','U')) with check (mag('tijd','U'));
grant select, insert, update on tijd_feestdag to erp_app;
create trigger trg_audit_tijd_feestdag after insert or delete or update on tijd_feestdag for each row execute function schrijf_audit();
create trigger trg_meta_tijd_feestdag before update on tijd_feestdag for each row execute function bijwerk_metadata();
create index if not exists tijd_moment_mw_idx on tijd_moment(medewerker_id, tijdstip) where actief and verwijderd_op is null;
create index if not exists tijd_afwezigheid_idx on tijd_afwezigheid(van, tot) where verwijderd_op is null;
create unique index if not exists tijd_verlofteller_uniek on tijd_verlofteller(medewerker_id, jaar) where verwijderd_op is null;
create unique index if not exists tijd_feestdag_uniek on tijd_feestdag(datum) where verwijderd_op is null;
-- Iedereen klokt: elke rol mag lezen, maken en wijzigen; wie wat van wie ziet, bewaakt de API (eigen tijd, team, beheer).
insert into recht (rol, entiteit, acties) select r::rol, 'tijd', 'RCU' from unnest(array['verkoop','planning','productie','montage','boekhouding','beheerder','systeem']) r
  where not exists (select 1 from recht where entiteit = 'tijd' and rol = r::rol);
insert into tijd_rooster (naam, type, dagen) select 'Voltijds 38 uur', 'vast', '[{"begin":"08:00","einde":"16:06"},{"begin":"08:00","einde":"16:06"},{"begin":"08:00","einde":"16:06"},{"begin":"08:00","einde":"16:06"},{"begin":"08:00","einde":"16:06"},null,null]'::jsonb
  where not exists (select 1 from tijd_rooster);
