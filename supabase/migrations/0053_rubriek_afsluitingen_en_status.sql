-- 0053 Vijfde rubriek "afsluitingen" en een status per lijn in het globaal
-- overzicht (Tom 2026-11-26, L01 deel 2). De statussen staan los van de LSB
-- vinkjes: een lijn gaat nog altijd naar een LSB en krijgt daarnaast een status.
--
-- Twee losse sets, naargelang de rubriek:
--  * artikellijnen (alles behalve opdracht): VER vervangen, BES besteld,
--    GEP geplaatst, PRO doorgegeven aan productie, GAL gegalvaniseerd,
--    COA coating, MCP metaliseren en coating, STO terug gekomen en in stock.
--  * opdrachtlijnen: OTP te plannen, OGP gepland, OAW af te werken,
--    OOK afgewerkt, OTF te factureren.

-- De rubriek-check uitbreiden met afsluitingen (de inline check uit 0051 heet
-- projectregel_rubriek_check).
alter table projectregel drop constraint if exists projectregel_rubriek_check;
alter table projectregel add constraint projectregel_rubriek_check
  check (rubriek in ('accessoires', 'afsluitingen', 'automatisering', 'hekwerk', 'opdracht'));

-- Eén status-kolom, met een check die de juiste set per rubriek afdwingt. Leeg
-- mag altijd (een lijn zonder status).
alter table projectregel add column status text;
alter table projectregel add constraint projectregel_status_geldig check (
  status is null
  or (rubriek = 'opdracht' and status in ('OTP','OGP','OAW','OOK','OTF'))
  or (rubriek <> 'opdracht' and status in ('VER','BES','GEP','PRO','GAL','COA','MCP','STO'))
);
comment on column projectregel.status is
  'Status van de lijn. Artikellijnen: VER/BES/GEP/PRO/GAL/COA/MCP/STO. Opdrachtlijnen: OTP/OGP/OAW/OOK/OTF.';
