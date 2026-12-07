-- 0082: typering per project en per subproject (Tom 7 dec, TS-06 L50): model, kleur
-- (leeg = afgeleid uit de productfiches, ingevuld = manuele overschrijving) en algemene
-- info uit een lijst, met vrije ingave.
alter table subproject
  add column model text check (char_length(model) <= 120),
  add column kleur text check (char_length(kleur) <= 200),
  add column algemene_info text check (algemene_info in ('EV','DV','VH','SR','DSR','SV','DSV','AFSP','balustrade','trapleuning','raambeveiliging','vrij')),
  add column algemene_info_vrij text check (char_length(algemene_info_vrij) <= 200);
alter table project
  add column model text check (char_length(model) <= 120),
  add column kleur text check (char_length(kleur) <= 200),
  add column algemene_info text check (algemene_info in ('EV','DV','VH','SR','DSR','SV','DSV','AFSP','balustrade','trapleuning','raambeveiliging','vrij')),
  add column algemene_info_vrij text check (char_length(algemene_info_vrij) <= 200);
