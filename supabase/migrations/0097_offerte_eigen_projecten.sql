-- 0097 (Tom 8 dec): een nieuwe offerte in een bestaand dossier krijgt een eigen projectvoorstel.
-- Bij akkoord komen nieuwe projecten erbij; bestaande projecten blijven onaangeroerd.
alter table offerte add column if not exists eigen_projecten boolean not null default false;
comment on column offerte.eigen_projecten is 'True: de offerte heeft een eigen projectvoorstel, ook al hangt ze aan een project (0097).';
