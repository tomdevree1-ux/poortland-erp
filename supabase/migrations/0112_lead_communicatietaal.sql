-- 0112: communicatietaal van de hoofdcontact op de lead (Tom 10 dec 2026, TS-04 L23).
alter table lead add column if not exists communicatietaal taal not null default 'nl';
comment on column lead.communicatietaal is 'Taal voor offertes en mails aan de hoofdcontact; gaat bij omzetting mee naar de klant.';
