-- Double wing (DV): sizes of the second wing on a product line (Tom 11 dec, TS-06 L93).
alter table projectregel
  add column if not exists tweede_breedte_mm integer,
  add column if not exists tweede_hoogte_mm integer,
  add column if not exists tweede_diepte_mm integer;
