-- 0090: een bon krijgt een plaats in de agenda (Tom 7 dec, TS-06 L59): begin, einde en ploeg.
alter table werkbon
  add column gepland_start timestamptz,
  add column gepland_eind timestamptz,
  add column ploeg_id uuid references ploeg(id) on delete set null,
  add constraint werkbon_gepland_volgorde check (gepland_eind is null or gepland_start is null or gepland_eind > gepland_start);
create index if not exists werkbon_gepland_start_idx on werkbon (gepland_start) where verwijderd_op is null;
