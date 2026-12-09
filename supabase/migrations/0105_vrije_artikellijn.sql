-- 0105 (Tom 9 dec): een artikellijn mag zonder artikel, als vrije lijn met een omschrijving.
alter table projectregel drop constraint if exists projectregel_artikel_of_opdracht;
alter table projectregel add constraint projectregel_artikel_of_omschrijving
  check (artikel_id is not null or artikel_code is not null or rubriek = 'opdracht' or length(trim(coalesce(omschrijving, ''))) > 0);
