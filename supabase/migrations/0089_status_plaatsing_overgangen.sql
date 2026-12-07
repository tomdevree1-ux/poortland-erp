-- 0089: overgangen voor de plaatsing (Tom 7 dec, TS-06 L59). Afgesloten wordt niet meer gebruikt;
-- Geplaatst is de laatste stap. Plaatsing gepland en Geplaatst zet het systeem zelf (bonnen gepland
-- of getekend); terug naar Plaatsing plannen als een bon uit de agenda gaat.
delete from statusovergang where entiteit in ('project','order') and van_status = 'gemonteerd' and naar_status = 'afgesloten';
insert into statusovergang (entiteit, van_status, naar_status, toegestane_rollen)
select e, v, n, r::rol[] from (values
  ('gemonteerd','plaatsing_plannen','{planning,productie,montage,beheerder}'),
  ('plaatsing_plannen','gemonteerd','{planning,beheerder}'),
  ('plaatsing_plannen','plaatsing_gepland','{planning,beheerder,systeem}'),
  ('plaatsing_gepland','plaatsing_plannen','{planning,beheerder,systeem}'),
  ('plaatsing_gepland','geplaatst','{montage,planning,beheerder,systeem}'),
  ('plaatsing_plannen','geplaatst','{beheerder,systeem}'),
  ('geplaatst','plaatsing_gepland','{planning,beheerder}')
) as x(v, n, r) cross join (values ('project'), ('order')) as y(e)
on conflict do nothing;
update project set status = 'geplaatst' where status = 'afgesloten';
update "order" set status = 'geplaatst' where status = 'afgesloten';
