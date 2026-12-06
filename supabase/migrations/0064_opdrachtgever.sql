-- 0064 Opdrachtgever en eindklant (Tom 2026-12-06, gratis binnen de maandvergoeding,
-- TS-01 en TS-06 sectie 9.11). Beide zijn een klant (firma of natuurlijk persoon) met
-- eigen contactpersonen. Het dossier is van de eindklant en kan een opdrachtgever hebben
-- (aannemer, architect, syndicus). Per project kies je wie offerte en factuur krijgt.

alter table klant
  add column mobiel text,
  add column facturatie_email text,
  add column btw_plichtig boolean not null default false;
comment on column klant.mobiel is 'Algemeen mobiel nummer (naast het algemene telefoonnummer).';
comment on column klant.facturatie_email is 'E-mailadres voor offertes en facturen; leeg = het algemene e-mailadres.';

alter table contactpersoon
  add column taal text check (taal in ('nl', 'fr', 'en')),
  add column opmerking text;

alter table dossier
  add column opdrachtgever_klant_id uuid references klant(id) on delete set null;
comment on column dossier.opdrachtgever_klant_id is
  'Opdrachtgever die bestelt voor de eindklant (de klant van het dossier); leeg = geen.';
create index idx_dossier_opdrachtgever on dossier (opdrachtgever_klant_id) where opdrachtgever_klant_id is not null;
alter table dossier add constraint dossier_opdrachtgever_niet_zelf
  check (opdrachtgever_klant_id is null or opdrachtgever_klant_id <> klant_id);

alter table project
  add column factuur_aan text not null default 'eindklant' check (factuur_aan in ('eindklant', 'opdrachtgever'));
comment on column project.factuur_aan is
  'Wie de offerte en factuur van dit project krijgt: de eindklant of de opdrachtgever van het dossier.';
