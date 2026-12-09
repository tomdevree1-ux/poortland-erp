-- 0103 (Tom 8 dec): toeleveranciers voor voorbehandeling (verzinkerijen) en lakwerk (lakkerijen),
-- te kiezen per lijn in de productfiche. Beheer door de planning (Jef) en de beheerder.
create table if not exists toeleverancier (
  id uuid primary key default gen_random_uuid(),
  soort text not null check (soort in ('verzinkerij','lakkerij')),
  naam text not null check (length(naam) between 1 and 120),
  adres text check (adres is null or length(adres) <= 200),
  telefoon text check (telefoon is null or length(telefoon) <= 40),
  email text check (email is null or length(email) <= 200),
  btw_nummer text check (btw_nummer is null or length(btw_nummer) <= 30),
  is_actief boolean not null default true,
  aangemaakt_op timestamptz not null default now(),
  aangemaakt_door uuid,
  gewijzigd_op timestamptz not null default now(),
  gewijzigd_door uuid,
  versie integer not null default 1,
  verwijderd_op timestamptz,
  bewaren_tot date
);
alter table toeleverancier enable row level security;
create policy toeleverancier_select on toeleverancier for select using (mag('project','R') and (verwijderd_op is null or mag('planning','U')));
create policy toeleverancier_insert on toeleverancier for insert with check (mag('planning','C'));
create policy toeleverancier_update on toeleverancier for update using (mag('planning','U')) with check (mag('planning','U'));
grant select, insert, update on toeleverancier to erp_app;
create trigger trg_audit_toeleverancier after insert or delete or update on toeleverancier for each row execute function schrijf_audit();
create trigger trg_meta_toeleverancier before update on toeleverancier for each row execute function bijwerk_metadata();

insert into toeleverancier (soort, naam, adres, telefoon, email, btw_nummer) values
  ('lakkerij', 'Plastimetal', 'Industriepark A 51, 2220 Heist-op-den-Berg', '+32 15 24 93 18', null, null),
  ('lakkerij', 'Galvacoat Steelcoat', 'Dellestraat 28, 3560 Lummen', null, null, 'BE 0869.724.467'),
  ('lakkerij', 'DBM', 'Baeckelmansstraat 131 / Unit 23, 2830 Willebroek', '+32 3 375 31 80', 'info@dbm61.be', null),
  ('verzinkerij', 'PAS NV', 'Kasteelstraat 47, 1840 Londerzeel', '+32 52 30 90 10', null, 'BE 0447.413.983'),
  ('verzinkerij', 'ZINQ Antwerpen', 'Toekomstlaan 18, 2900 Schoten', '+32 3 647 02 55', 'antwerpen@zinq.com', null),
  ('verzinkerij', 'ZINQ Gent', 'Skaldenstraat 61, 9042 Gent', '+32 9 251 62 97', 'gent@zinq.com', null);
