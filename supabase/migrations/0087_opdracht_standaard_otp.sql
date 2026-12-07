-- 0087: elke opdrachtlijn heeft standaard de status OTP, te plannen (Tom 7 dec, TS-06 L58).
-- Nieuwe lijnen krijgen OTP in de API; bestaande lijnen zonder status worden hier OTP.
update projectregel set status = 'OTP' where rubriek = 'opdracht' and status is null and verwijderd_op is null;
