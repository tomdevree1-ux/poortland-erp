-- 0107 Tijdsregistratie: pauze zelf ingeven in plaats van een vaste aftrek (Jef 9 dec, TS-18 L02).
-- Buitendienst: pauze meestal doorbetaald, tenzij ze zelf een pauze opgeven. Binnendienst: meestal onbetaald, niet altijd.
-- Dus: geen automatische aftrek meer. Een pauze is een gat tussen twee werkblokken (knop Pauze, of achteraf via correctie).
-- Het rooster krijgt per dag een eigen pauze in minuten (0 = doorbetaald).

alter table tijd_moment drop constraint if exists tijd_moment_bron_check;
alter table tijd_moment add constraint tijd_moment_bron_check check (bron in ('klok','correctie','pauze'));

alter table tijd_correctie drop constraint if exists tijd_correctie_wat_check;
alter table tijd_correctie add constraint tijd_correctie_wat_check
  check (wat in ('in_toevoegen','uit_toevoegen','wijzigen','vervallen','pauze_toevoegen'));

-- Het bestaande rooster hield 30 min pauze in via de vaste aftrek; die pauze staat nu expliciet in het rooster.
update tijd_rooster set dagen = (
  select jsonb_agg(case when d = 'null'::jsonb then d else d || '{"pauze":30}'::jsonb end order by i)
  from jsonb_array_elements(dagen) with ordinality as x(d, i))
where naam = 'Voltijds 38 uur' and verwijderd_op is null;
