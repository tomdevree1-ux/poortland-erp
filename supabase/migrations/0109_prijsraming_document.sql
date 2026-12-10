-- 0109 Prijsraming als volwaardig document naast de prijsofferte (Tom 9 dec, TS-05 L21, TS-04 L13).
-- 1. Eigen nummerreeks PR-JJJJ-NNNN voor prijsramingen; offertes houden OFF-JJJJ-NNNN.
-- 2. (0110) Het losse bedrag "prijsraming" op de lead (prijsindicatie en datum) verdwijnt; de bedragen
--    zijn testgegevens en worden niet omgezet (Tom 9 dec).

create table if not exists raming_reeks (
  jaar integer primary key,
  volgende integer not null
);
alter table raming_reeks enable row level security;

create or replace function volgend_ramingnummer()
returns text language plpgsql security definer set search_path = public as $$
declare
  v_jaar integer := extract(year from now())::integer;
  v_volgende integer;
begin
  insert into raming_reeks (jaar, volgende) values (v_jaar, 1) on conflict (jaar) do nothing;
  update raming_reeks set volgende = volgende + 1 where jaar = v_jaar returning volgende - 1 into v_volgende;
  return 'PR-' || v_jaar || '-' || lpad(v_volgende::text, 4, '0');
end; $$;
revoke all on function volgend_ramingnummer() from public;
grant execute on function volgend_ramingnummer() to erp_app, service_role;

-- Bestaande prijsramingen (testgegevens) krijgen een nummer uit de nieuwe reeks, alle versies samen.
do $$
declare r record; v text;
begin
  for r in select distinct nummer from offerte where soort = 'prijsraming' and nummer not like 'PR-%' order by nummer loop
    v := volgend_ramingnummer();
    update offerte set nummer = v where soort = 'prijsraming' and nummer = r.nummer;
  end loop;
end $$;

-- De kolommen prijsindicatie en prijsindicatie_doorgegeven_op verdwijnen in 0110, pas na de uitrol
-- van de backend die ze niet meer leest (anders breekt acc tussen migratie en deploy).
