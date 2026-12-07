-- 0085: commentaar per lijn is voortaan het notitiejournaal (Tom 7 dec, TS-06 L56). Bestaand
-- commentaar uit de productfiche wordt een notitie van wie de lijn laatst wijzigde.
insert into projectregel_notitie (projectregel_id, tekst, aangemaakt_door, aangemaakt_op)
select r.id, trim(r.commentaar), coalesce(r.gewijzigd_door, r.aangemaakt_door), r.gewijzigd_op
from projectregel r
where coalesce(trim(r.commentaar), '') <> '' and coalesce(r.gewijzigd_door, r.aangemaakt_door) is not null;
update projectregel set commentaar = null
where coalesce(trim(commentaar), '') <> '' and coalesce(gewijzigd_door, aangemaakt_door) is not null;
