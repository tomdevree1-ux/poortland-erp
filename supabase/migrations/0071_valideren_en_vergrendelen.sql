-- 0071 Valideren en vergrendelen (Tom 6 dec, TS-06 L26).
-- Een project start als Concept: alles is nog wijzigbaar. Valideren zet het op
-- Aangemaakt, vergrendelt de inhoud en zet de bonnen (LSB) klaar. Ontgrendelen kan
-- iedereen die het project mag wijzigen; daarna valideer je opnieuw.
alter table project alter column status set default 'concept';
alter table project add column vergrendeld boolean not null default false;
alter table project add column gevalideerd_op timestamptz;
alter table project add column gevalideerd_door uuid references medewerker(id);

-- Bestaande projecten (Tom): Aangemaakt wordt Concept; projecten verder in de stroom
-- blijven waar ze zijn en gelden als gevalideerd. De statusbewaking even uit, want
-- dit is een eenmalige omzetting en geen overgang door een gebruiker.
alter table project disable trigger trg_status_project;
update project set status = 'concept' where status = 'aangemaakt';
update project set vergrendeld = true, gevalideerd_op = now()
  where status not in ('concept','geannuleerd');
alter table project enable trigger trg_status_project;

-- Overgangen: valideren (concept naar aangemaakt) door wie het project mag wijzigen.
insert into statusovergang (entiteit, van_status, naar_status, toegestane_rollen) values
  ('project','concept','aangemaakt','{verkoop,planning,productie,beheerder}'),
  ('project','concept','geannuleerd','{verkoop,beheerder}');

-- Het klaarzetten van de bonnen bij het valideren loopt onder de rol systeem, zodat
-- ook verkoop en productie (geen recht C op werkbon) kunnen valideren.
insert into recht (rol, entiteit, acties) values ('systeem','werkbon','RC')
  on conflict do nothing;
