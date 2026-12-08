-- 0096: product en type, RAL-code en lakklasse op project en subproject (Tom 8 dec, TS-06 L63).
-- Algemene info wordt opgesplitst: product (poort, overkapping, afspanning, balustrade,
-- trapleuning, raambeveiliging, vrije ingave) en bij een poort het type (EV, DV, VH, SR, DSR,
-- SV, DSV). De vrije tekst blijft in algemene_info_vrij. De kleur kies je als RAL-code.

alter table project add column if not exists product text;
alter table project add column if not exists product_type text;
alter table project add column if not exists ral_code text;
alter table project add column if not exists lakklasse text;
alter table subproject add column if not exists product text;
alter table subproject add column if not exists product_type text;
alter table subproject add column if not exists ral_code text;
alter table subproject add column if not exists lakklasse text;

-- Bestaande algemene info omzetten.
update project set product = case
    when algemene_info in ('EV','DV','VH','SR','DSR','SV','DSV') then 'poort'
    when algemene_info = 'AFSP' then 'afspanning'
    else algemene_info end,
  product_type = case when algemene_info in ('EV','DV','VH','SR','DSR','SV','DSV') then algemene_info end,
  algemene_info = null
where algemene_info is not null and product is null;
update subproject set product = case
    when algemene_info in ('EV','DV','VH','SR','DSR','SV','DSV') then 'poort'
    when algemene_info = 'AFSP' then 'afspanning'
    else algemene_info end,
  product_type = case when algemene_info in ('EV','DV','VH','SR','DSR','SV','DSV') then algemene_info end,
  algemene_info = null
where algemene_info is not null and product is null;
