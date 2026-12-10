-- Customer signs the job on the iPad (Tom 10 dec, TS-09 L09): reason for a line that was not done,
-- a remark meant for the customer, who signed, agreement with reservation, the fitter's signature,
-- and the frozen pdf with its hash once the fitter validates and sends it to the customer.
alter table public.werkbonregel
  add column if not exists niet_uitgevoerd_reden text;
alter table public.werkbon
  add column if not exists opmerking_klant text,
  add column if not exists klant_naam text,
  add column if not exists klant_opmerking text,
  add column if not exists akkoord_voorbehoud boolean not null default false,
  add column if not exists voorbehoud_tekst text,
  add column if not exists plaatser_naam text,
  add column if not exists plaatser_handtekening_pad text,
  add column if not exists pdf_pad text,
  add column if not exists pdf_hash text,
  add column if not exists gevalideerd_op timestamptz,
  add column if not exists gevalideerd_door uuid references public.medewerker(id);
