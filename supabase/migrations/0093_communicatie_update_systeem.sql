-- 0093: communicatie had geen update policy, waardoor het herkoppelen van een verzonden
-- offertemail naar de klant bij het omzetten van een lead stil op 0 rijen uitkwam en het
-- omzetten faalde (Tom 8 dec, TS-04 L11). Enkel de systeemrol mag communicatie bijwerken
-- (naast de beheerder, die al U had); gebruikers houden lezen en aanmaken.

create policy communicatie_update on communicatie
  for update
  using (mag('communicatie', 'U'))
  with check (mag('communicatie', 'U'));

update recht set acties = 'RCU' where entiteit = 'communicatie' and rol = 'systeem';
