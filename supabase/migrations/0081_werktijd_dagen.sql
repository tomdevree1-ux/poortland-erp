-- 0081: werktijd in dagen en uren (Tom 7 dec, TS-06 L49). uren_werk blijft de uren
-- bovenop de dagen; dagen en uren staan apart, zonder vaste lengte van een werkdag.
alter table rubriek_kenmerk add column dagen_werk integer check (dagen_werk between 0 and 365);
