-- TS-05 L13 (Tom 7 dec): het nummer is de offerte, de versie is een herziening ervan.
-- Een nieuwe offerte krijgt een nieuw nummer en versie 1; een nieuwe versie houdt
-- hetzelfde nummer. Uniek wordt dus (nummer, versie) in plaats van het nummer alleen.
alter table offerte drop constraint if exists offerte_nummer_key;
drop index if exists offerte_versie_uniek_per_project;
create unique index if not exists offerte_nummer_versie_uniek on offerte (nummer, versie_offerte);

-- Een nieuwe versie vervangt de vorige bij het verzenden.
insert into statusovergang (entiteit, van_status, naar_status, toegestane_rollen)
select 'offerte', v.van, 'vervangen', '{verkoop,beheerder}'
from (values ('verzonden'), ('verlopen'), ('geweigerd')) as v(van)
where not exists (select 1 from statusovergang s
  where s.entiteit = 'offerte' and s.van_status = v.van and s.naar_status = 'vervangen');

-- Bestaande offertes: elk nummer was tot nu een losse offerte, dus versie 1.
update offerte set versie_offerte = 1 where versie_offerte <> 1;
