-- 0094: projectvoorstel op de offerte (Tom 8 dec, TS-05 L19). Zolang een offerte aan een lead
-- hangt, bestaat het project nog niet: de verkoper legt hoofdproject en subprojecten (typering en
-- productvelden) vast op de offerte. Bij het omzetten of bij akkoord vult dit het nieuwe project in.

alter table offerte add column if not exists projectvoorstel jsonb;
