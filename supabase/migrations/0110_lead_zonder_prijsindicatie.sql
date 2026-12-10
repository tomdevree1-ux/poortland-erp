-- 0110 Het losse bedrag "prijsraming" op de lead verdwijnt (Tom 9 dec, TS-04 L13).
-- De bedragen zijn testgegevens en worden niet omgezet. Toepassen na de uitrol van de backend
-- die deze kolommen niet meer leest.
alter table lead drop column if exists prijsindicatie;
alter table lead drop column if exists prijsindicatie_doorgegeven_op;
