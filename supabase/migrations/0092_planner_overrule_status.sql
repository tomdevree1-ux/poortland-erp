-- 0092: planner en beheerder mogen een project altijd naar elke status van de kanban
-- slepen (Tom 8 dec, TS-06 L62). De automatische opvolging (ProjectStatusService) blijft
-- werken; de mens kan altijd overrulen. Andere rollen houden de strikte keten.
-- Daarnaast een leesbare melding bij een geweigerde overgang in plaats van de technische codes.

with statussen(s) as (
  values ('concept'), ('aangemaakt'), ('in_productie'), ('externe_behandeling'), ('klaar_voor_montage'),
         ('gemonteerd'), ('plaatsing_plannen'), ('plaatsing_gepland'), ('geplaatst')
)
insert into statusovergang (entiteit, van_status, naar_status, toegestane_rollen)
select 'project', a.s, b.s, array['planning', 'beheerder']::rol[]
from statussen a cross join statussen b
where a.s <> b.s
on conflict (entiteit, van_status, naar_status) do update
  set toegestane_rollen = (
    select array_agg(distinct r) from unnest(statusovergang.toegestane_rollen || array['planning', 'beheerder']::rol[]) r
  );

create or replace function public.statustekst(p text)
returns text language sql immutable set search_path = '' as $$
  select upper(left(replace(p, '_', ' '), 1)) || substr(replace(p, '_', ' '), 2)
$$;

create or replace function public.bewaak_status()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if new.status is distinct from old.status then
    if not mag(tg_argv[0], 'S') then
      raise exception 'Geen recht op statuswijziging voor %', tg_argv[0]
        using errcode = '42501';
    end if;
    if not exists (
      select 1 from statusovergang s
      where s.entiteit = tg_argv[0]
        and s.van_status = old.status::text
        and s.naar_status = new.status::text
        and s.toegestane_rollen && huidige_rollen()
    ) then
      raise exception 'Van % naar % mag niet in één stap. Volg de tussenstappen of vraag het aan de planner.',
        statustekst(old.status::text), statustekst(new.status::text) using errcode = 'P0001';
    end if;
  end if;
  return new;
end; $function$;
