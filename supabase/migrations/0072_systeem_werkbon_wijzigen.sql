-- 0072 Bij opnieuw valideren gaan verwijderde lijnen van de bonnen (Tom 6 dec, TS-06 L27).
-- Dat loopt onder de rol systeem, die daarvoor ook U op werkbon (en dus werkbonregel) krijgt.
update recht set acties = 'RCU' where rol = 'systeem' and entiteit = 'werkbon';
