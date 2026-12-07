-- 0084: losse lijnen van herstelling en onderhoud (van voor Aanmaken, TS-06 L47) krijgen
-- alsnog een eigen bon, zodat ze in het journaal staan zoals elk ander bezoek (Tom 7 dec, L53).
do $$
declare g record; nieuwe uuid;
begin
  for g in
    select r.project_id, r.subproject_id, r.lsb_type, (array_agg(r.aangemaakt_door order by r.aangemaakt_op) filter (where r.aangemaakt_door is not null))[1] as door
    from projectregel r
    where r.verwijderd_op is null and r.werkbon_id is null and r.werksoort in ('herstelling','onderhoud')
      and r.lsb_type in ('herstelling','onderhoud')
    group by r.project_id, r.subproject_id, r.lsb_type
  loop
    continue when g.door is null;
    insert into werkbon (project_id, subproject_id, type, plaatser_id, aangemaakt_door)
    values (g.project_id, g.subproject_id, g.lsb_type::text::werkbon_type, g.door, g.door) returning id into nieuwe;
    update projectregel set werkbon_id = nieuwe
      where project_id = g.project_id and subproject_id is not distinct from g.subproject_id
        and lsb_type = g.lsb_type and werkbon_id is null and verwijderd_op is null and werksoort in ('herstelling','onderhoud');
    insert into werkbonregel (werkbon_id, soort, omschrijving, aantal, projectregel_id, aangemaakt_door)
      select nieuwe, 'uitgevoerd_werk', coalesce(r.omschrijving, ''), r.aantal, r.id, g.door
      from projectregel r where r.werkbon_id = nieuwe and r.verwijderd_op is null;
  end loop;
end $$;
