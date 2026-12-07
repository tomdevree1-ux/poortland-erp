-- 0091: de rol systeem mag de projectstatus volgen (Plaatsing gepland, Geplaatst; TS-06 L59).
update recht set acties = 'RUS' where rol = 'systeem' and entiteit = 'project';
