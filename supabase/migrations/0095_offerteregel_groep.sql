-- 0095: offertelijnen per (sub)project (Tom 8 dec, TS-05 L20). Leeg is het hoofdproject;
-- anders de sleutel van het subproject uit het projectvoorstel, die bij het omzetten het id
-- van het subproject wordt. Enkel voor de offerte en de pdf (totaal per groep); de lijnen
-- gaan niet mee naar het project.

alter table offerteregel add column if not exists groep uuid;
