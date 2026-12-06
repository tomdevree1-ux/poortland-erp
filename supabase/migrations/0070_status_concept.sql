-- 0070 Nieuwe eerste projectstatus Concept (Tom 6 dec, TS-06 L26). Apart van 0071
-- omdat een nieuwe enumwaarde pas na de transactie bruikbaar is.
alter type order_status add value if not exists 'concept' before 'aangemaakt';
