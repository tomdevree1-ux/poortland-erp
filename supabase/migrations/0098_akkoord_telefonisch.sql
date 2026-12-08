-- 0098 (Tom 8 dec): akkoord van de klant ook telefonisch, en een akkoord zonder bestand
-- (bijvoorbeeld een e-mail die je niet oplaadt). Het bewijs blijft optioneel.
alter table signing_documents drop constraint if exists signing_documents_manual_channel_check;
alter table signing_documents add constraint signing_documents_manual_channel_check
  check (manual_channel in ('post','email','phone','office','site_visit','whatsapp','other'));
