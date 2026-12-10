-- Laatst gekend VIES antwoord per btw nummer (Tom 10 dec, TS-04 L29). Toegepast 10 dec.
create table if not exists btw_controle (
  nummer text primary key,
  status text not null check (status in ('geldig','ongeldig')),
  naam text, straat text, postcode text, gemeente text,
  gecontroleerd_op timestamptz not null default now()
);
alter table btw_controle enable row level security;
create policy btw_controle_select on btw_controle for select to erp_app using (true);
create policy btw_controle_insert on btw_controle for insert to erp_app with check (true);
create policy btw_controle_update on btw_controle for update to erp_app using (true) with check (true);
grant select, insert, update on btw_controle to erp_app;
