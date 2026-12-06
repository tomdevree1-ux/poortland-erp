-- 0057 Datum waarop de richtprijs telefonisch doorgegeven werd (Tom 2026-12-06).
-- Standaard vandaag in het scherm; aanpasbaar. Leeg als er geen richtprijs is.
alter table lead add column prijsindicatie_doorgegeven_op date;
comment on column lead.prijsindicatie_doorgegeven_op is
  'De dag waarop de richtprijs aan de klant doorgegeven werd.';
