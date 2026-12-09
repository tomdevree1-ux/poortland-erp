-- 0101 (Tom 8 dec): een contactpersoon (bv. architect) kan een eigen klantfiche krijgen (Maak klant).
-- Die klant kan dan de factuur van een project krijgen; de opdrachtgever verdwijnt uit de schermen.
alter table contactpersoon add column if not exists eigen_klant_id uuid references klant(id);
create index if not exists contactpersoon_eigen_klant_idx on contactpersoon(eigen_klant_id) where eigen_klant_id is not null;
