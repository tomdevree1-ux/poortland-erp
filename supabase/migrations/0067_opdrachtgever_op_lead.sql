-- 0067 Opdrachtgever op de lead (Tom 6 dec, TS-04 en TS-06 L17).
-- De aanvraag komt vaak via een aannemer, architect of syndicus binnen. De lead
-- onthoudt die opdrachtgever (een klant, vaak nieuw aangemaakt) en kiest of een
-- offerte vanuit de lead naar de eindklant of naar de opdrachtgever gaat. Bij het
-- omzetten gaan beide mee naar het dossier en het project.
alter table lead add column opdrachtgever_klant_id uuid references klant(id) on delete set null;
alter table lead add column offerte_aan text not null default 'eindklant'
  check (offerte_aan in ('eindklant','opdrachtgever'));
alter table lead add constraint lead_opdrachtgever_niet_klant
  check (opdrachtgever_klant_id is null or klant_id is null or opdrachtgever_klant_id <> klant_id);
create index idx_lead_opdrachtgever on lead (opdrachtgever_klant_id) where opdrachtgever_klant_id is not null;
