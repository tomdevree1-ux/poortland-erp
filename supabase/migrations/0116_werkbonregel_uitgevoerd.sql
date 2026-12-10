-- Veld (Tom 10 dec, TS-09 L01): each job line from the dossier gets a tick "uitgevoerd",
-- the same way for placement, repair, maintenance and automation jobs.
alter table public.werkbonregel
  add column if not exists uitgevoerd boolean not null default false,
  add column if not exists uitgevoerd_op timestamptz,
  add column if not exists uitgevoerd_door uuid references public.medewerker(id);
