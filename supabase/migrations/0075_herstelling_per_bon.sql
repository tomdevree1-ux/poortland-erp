-- TS-06 L35 (Tom 7 dec): elke herstelling en elk onderhoudsbezoek is een eigen bon.
-- Een lijn van herstelling of onderhoud hangt daarom vast aan één bon, zodat een
-- nieuwe herstelling de lijnen van een vorige niet overneemt.
alter table projectregel add column if not exists werkbon_id uuid references werkbon(id) on delete set null;
create index if not exists projectregel_werkbon_idx on projectregel (werkbon_id) where werkbon_id is not null;

-- Bestaande lijnen: koppelen aan de bon waarop ze al staan (de oudste, als het er meer zijn).
update projectregel r set werkbon_id = (
  select w.id from werkbonregel wr join werkbon w on w.id = wr.werkbon_id
  where wr.projectregel_id = r.id and wr.verwijderd_op is null and w.verwijderd_op is null and w.type::text = r.lsb_type::text
  order by w.aangemaakt_op limit 1)
where r.werkbon_id is null and r.lsb_type::text in ('herstelling','onderhoud');
