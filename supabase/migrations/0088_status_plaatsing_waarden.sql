-- 0088: drie nieuwe projectstatussen voor de plaatsing (Tom 7 dec, TS-06 L59).
alter type order_status add value if not exists 'plaatsing_plannen' after 'gemonteerd';
alter type order_status add value if not exists 'plaatsing_gepland' after 'plaatsing_plannen';
alter type order_status add value if not exists 'geplaatst' after 'plaatsing_gepland';
