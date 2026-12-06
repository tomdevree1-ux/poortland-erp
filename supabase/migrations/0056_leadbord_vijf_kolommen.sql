-- 0056 Leadbord met vijf kolommen en raming/offerte rechtstreeks op de lead
-- (TS-04 sectie 3 en 11, beslissing Tom 2026-12-06).
--
-- 1. De leadstatus volgt de verkoopweg: nieuw, prijsraming, prijsofferte,
--    gewonnen, verloren. De kolom wordt afgeleid uit wat er op de lead hangt
--    (getekende offerte > offerte > prijsraming of richtprijs > nieuw) en kan
--    altijd overruld worden door te slepen; status_manueel houdt die keuze vast.
-- 2. Een prijsraming of offerte kan bestaan op een lead zonder dossier. Zodra er
--    een dossier ontstaat, verhuist ze naar het project (lead_id blijft staan).
-- 3. Communicatie kan gelogd worden op een lead zonder klant (verzonden offerte).

alter table lead disable trigger trg_status_lead;

-- 1. Nieuwe statusenum (her aanmaken: oude waarden gekwalificeerd en omgezet vervallen)
drop index if exists idx_lead_status;
alter table lead alter column status drop default;
create type lead_status_v2 as enum ('nieuw','prijsraming','prijsofferte','gewonnen','verloren');
alter table lead alter column status type lead_status_v2 using (
  case status::text when 'verloren' then 'verloren' else 'nieuw' end
)::lead_status_v2;
drop type lead_status;
alter type lead_status_v2 rename to lead_status;
alter table lead alter column status set default 'nieuw';
create index idx_lead_status on lead (status) where verwijderd_op is null;

alter table lead add column status_manueel boolean not null default false;
comment on column lead.status_manueel is
  'Waar: de kolom is manueel gekozen (slepen of verliezen) en wordt niet meer automatisch afgeleid tot iemand ze opnieuw wijzigt.';
update lead set status_manueel = true where status = 'verloren';

-- 2. Raming en offerte op de lead
alter table offerte alter column project_id drop not null;
alter table offerte add column lead_id uuid references lead(id) on delete restrict;
alter table offerte add constraint offerte_heeft_eigenaar check (project_id is not null or lead_id is not null);
create index offerte_lead_idx on offerte (lead_id) where lead_id is not null;
comment on column offerte.lead_id is
  'De lead waarop de raming of offerte werd opgemaakt. Blijft staan nadat ze naar het project verhuisde.';

-- 3. Communicatie bij een lead zonder klant
alter table communicatie alter column klant_id drop not null;
alter table communicatie add column lead_id uuid references lead(id) on delete set null;
alter table communicatie add constraint communicatie_heeft_eigenaar check (klant_id is not null or lead_id is not null);
create index communicatie_lead_idx on communicatie (lead_id) where lead_id is not null;

-- 4. Afgeleide kolom herrekenen voor alle niet-manuele leads
update lead l set status = (
  case
    when exists (select 1 from offerte o where o.verwijderd_op is null and o.status = 'goedgekeurd'
                 and (o.lead_id = l.id or (l.omgezet_project_id is not null and o.project_id = l.omgezet_project_id)))
      then 'gewonnen'
    when exists (select 1 from offerte o where o.verwijderd_op is null and o.soort = 'offerte'
                 and (o.lead_id = l.id or (l.omgezet_project_id is not null and o.project_id = l.omgezet_project_id)))
      then 'prijsofferte'
    when l.prijsindicatie is not null or exists (select 1 from offerte o where o.verwijderd_op is null and o.soort = 'prijsraming'
                 and (o.lead_id = l.id or (l.omgezet_project_id is not null and o.project_id = l.omgezet_project_id)))
      then 'prijsraming'
    else 'nieuw'
  end)::lead_status
where not l.status_manueel;

-- 5. Toegelaten overgangen: elke kolom naar elke andere (slepen, TS-04 sectie 3)
delete from statusovergang where entiteit = 'lead';
insert into statusovergang (entiteit, van_status, naar_status, toegestane_rollen)
select 'lead', v, n, '{verkoop,beheerder,systeem}'::rol[]
from unnest(array['nieuw','prijsraming','prijsofferte','gewonnen','verloren']) v,
     unnest(array['nieuw','prijsraming','prijsofferte','gewonnen','verloren']) n
where v <> n;

alter table lead enable trigger trg_status_lead;
