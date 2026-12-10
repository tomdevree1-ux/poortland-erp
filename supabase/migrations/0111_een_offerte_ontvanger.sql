-- 0111: precies één ontvanger van de offerte per klant en per lead (Tom 10 dec 2026, TS-04 L20).
-- Geen enkele contactpersoon aangeduid = de hoofdcontact (de klant of de lead zelf) ontvangt de offerte.

-- Opruimen: staan er meerdere aan, dan blijft enkel de meest recente staan.
with gerangschikt as (
  select id, row_number() over (partition by klant_id order by coalesce(gewijzigd_op, aangemaakt_op) desc) as rang
  from contactpersoon
  where klant_id is not null and ontvangt_offerte and verwijderd_op is null
)
update contactpersoon c set ontvangt_offerte = false
from gerangschikt g where g.id = c.id and g.rang > 1;

with gerangschikt as (
  select id, row_number() over (partition by lead_id order by coalesce(gewijzigd_op, aangemaakt_op) desc) as rang
  from contactpersoon
  where lead_id is not null and ontvangt_offerte and verwijderd_op is null
)
update contactpersoon c set ontvangt_offerte = false
from gerangschikt g where g.id = c.id and g.rang > 1;

create unique index if not exists contactpersoon_een_ontvanger_klant
  on contactpersoon (klant_id) where ontvangt_offerte and verwijderd_op is null and klant_id is not null;
create unique index if not exists contactpersoon_een_ontvanger_lead
  on contactpersoon (lead_id) where ontvangt_offerte and verwijderd_op is null and lead_id is not null;
