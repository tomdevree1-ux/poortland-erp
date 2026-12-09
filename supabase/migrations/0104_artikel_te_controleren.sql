-- 0104 (Tom 9 dec): nieuw artikel vanuit de artikelzoeker. Verkoop en planning mogen een artikel
-- aanmaken; het staat dan op te_controleren tot de beheerder het goedkeurt of samenvoegt.
alter table artikel add column if not exists te_controleren boolean not null default false;
update recht set acties = 'RC' where entiteit = 'artikel' and rol in ('verkoop','planning') and acties = 'R';
drop policy if exists artikel_insert on artikel;
create policy artikel_insert on artikel for insert
  with check (mag('artikel','U') or (mag('artikel','C') and te_controleren));
