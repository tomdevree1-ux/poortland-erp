-- TS-05 L13 (Tom 7 dec): een oudere versie van een offerte krijgt de status vervangen
-- zodra een nieuwe versie verzonden wordt. Nieuwe enumwaarde in een eigen migratie.
alter type offerte_status add value if not exists 'vervangen';
