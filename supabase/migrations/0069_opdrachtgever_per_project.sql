-- 0069 Opdrachtgever per project (Tom 6 dec, TS-06 L24, schema van Poortland).
-- Opdrachtgever en eindklant hangen onder het project, niet onder het dossier: een
-- klant kan een project via aannemer A en een ander via architect B hebben. De
-- eindklant blijft de klant van het dossier; het werfadres is het adres van plaatsing.
alter table project add column opdrachtgever_klant_id uuid references klant(id) on delete set null;
-- Bestaande opdrachtgevers van een dossier gaan naar al zijn projecten.
update project p set opdrachtgever_klant_id = d.opdrachtgever_klant_id
  from dossier d where d.id = p.dossier_id and d.opdrachtgever_klant_id is not null;
alter table project add constraint project_opdrachtgever_niet_klant
  check (opdrachtgever_klant_id is null or opdrachtgever_klant_id <> klant_id);
-- Zonder opdrachtgever gaat alles naar de eindklant.
update project set factuur_aan = 'eindklant' where opdrachtgever_klant_id is null and factuur_aan = 'opdrachtgever';
create index idx_project_opdrachtgever on project (opdrachtgever_klant_id) where opdrachtgever_klant_id is not null;
alter table dossier drop column opdrachtgever_klant_id;
