-- Artikelnamen in het Frans en Engels voor klantdocumenten (Tom 10 dec, TS-05). Toegepast 10 dec.
alter table artikel add column if not exists naam_fr text;
alter table artikel add column if not exists naam_en text;
alter table artikel add column if not exists vertaling_nagekeken boolean not null default false;
