-- 0077 Electronic signing of quotes (TS-05 section 6, Tom 7 Dec 2026).
-- A simple electronic signature (eIDAS art. 3(10)) with strengthened evidence: a secret
-- link, a one-time code by e-mail, a fixed text moment and an immutable record. Manual
-- signatures (a printed quote signed on paper and uploaded) use the same tables with
-- provider 'manual'. New tables use English names (Tom 7 Dec: the platform moves to English).

create table signing_documents (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null references offerte(id) on delete restrict,
  group_id uuid not null,                        -- all versions of the same quote number
  kind text not null default 'quote' check (kind in ('quote')),
  title text not null,
  lang text not null default 'nl' check (lang in ('nl','fr','en')),
  version integer not null check (version >= 1),
  status text not null default 'draft' check (status in
    ('draft','sent','awaiting_signature','signed','withdrawn','cancelled_by_client','superseded')),
  provider text not null default 'own' check (provider in ('own','manual')),
  recipient_email text,
  sent_by uuid references medewerker(id),
  sent_at timestamptz,
  reminder_sent_at timestamptz,
  token_hash text unique,                        -- sha256 of the raw token, never the token itself
  token_expires_at timestamptz,
  source_pdf_path text,
  content_hash text,                             -- sha256 of the source pdf at sending
  signature_field jsonb,                         -- page and box for the signature stamp
  signed_at timestamptz,
  signer_name text,
  signer_ip text,
  signer_user_agent text,
  signed_pdf_path text,
  pdf_hash text,
  manual_channel text check (manual_channel in ('post','email','office','site_visit','whatsapp','other')),
  manual_note text,
  uploaded_by uuid references medewerker(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (provider <> 'manual' or (status = 'signed' and manual_channel is not null))
);
create index signing_documents_quote_idx on signing_documents (quote_id);
create index signing_documents_group_idx on signing_documents (group_id, version);
create index signing_documents_open_idx on signing_documents (status, sent_at)
  where status in ('sent','awaiting_signature');

create table signing_codes (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references signing_documents(id) on delete cascade,
  code_hash text not null,                       -- sha256(document_id || ':' || code)
  sent_to text not null,
  expires_at timestamptz not null,
  attempts integer not null default 0,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index signing_codes_document_idx on signing_codes (document_id, created_at);

create table signing_events (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references signing_documents(id) on delete cascade,
  action text not null,
  old_status text,
  new_status text,
  actor_type text not null check (actor_type in ('staff','client','system')),
  actor_id uuid,
  ip text,
  user_agent text,
  document_version integer,
  description text,
  mail_provider_id text,
  created_at timestamptz not null default now()
);
create index signing_events_document_idx on signing_events (document_id, created_at);

-- Failed lookups of unknown tokens, per hashed IP, for the abuse alert.
create table signing_invalid_attempts (
  id uuid primary key default gen_random_uuid(),
  ip_hash text not null,
  created_at timestamptz not null default now()
);
create index signing_invalid_attempts_idx on signing_invalid_attempts (ip_hash, created_at);

-- ---- Locking (applies to every role, including the service role) ----

create or replace function signing_documents_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    if old.status = 'signed' then
      raise exception 'A signed document cannot be deleted' using errcode = 'P0001';
    end if;
    return old;
  end if;
  new.updated_at := now();
  if old.status = 'signed' then
    if new.status is distinct from old.status
      or new.quote_id is distinct from old.quote_id or new.group_id is distinct from old.group_id
      or new.version is distinct from old.version or new.title is distinct from old.title
      or new.lang is distinct from old.lang or new.provider is distinct from old.provider
      or new.recipient_email is distinct from old.recipient_email
      or new.sent_at is distinct from old.sent_at or new.token_hash is distinct from old.token_hash
      or new.source_pdf_path is distinct from old.source_pdf_path or new.content_hash is distinct from old.content_hash
      or new.signature_field is distinct from old.signature_field
      or new.signed_at is distinct from old.signed_at or new.signer_name is distinct from old.signer_name
      or new.signer_ip is distinct from old.signer_ip or new.signer_user_agent is distinct from old.signer_user_agent
      or new.manual_channel is distinct from old.manual_channel or new.manual_note is distinct from old.manual_note
      or new.uploaded_by is distinct from old.uploaded_by
      or (old.signed_pdf_path is not null and new.signed_pdf_path is distinct from old.signed_pdf_path)
      or (old.pdf_hash is not null and new.pdf_hash is distinct from old.pdf_hash) then
      raise exception 'A signed document is immutable' using errcode = 'P0001';
    end if;
  end if;
  return new;
end; $$;
create trigger trg_signing_documents_guard before update or delete on signing_documents
  for each row execute function signing_documents_guard();

create or replace function signing_events_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    raise exception 'Signing events are append only' using errcode = 'P0001';
  end if;
  -- Deleting is only possible together with a document that was never signed.
  if exists (select 1 from signing_documents d where d.id = old.document_id and d.status = 'signed') then
    raise exception 'Events of a signed document cannot be deleted' using errcode = 'P0001';
  end if;
  return old;
end; $$;
create trigger trg_signing_events_guard before update or delete on signing_events
  for each row execute function signing_events_guard();

revoke execute on function signing_documents_guard() from public, anon, authenticated;
revoke execute on function signing_events_guard() from public, anon, authenticated;

create trigger trg_audit_signing_documents after insert or update or delete on signing_documents
  for each row execute function schrijf_audit();

-- ---- Access: deny by default, staff via mag(), the public endpoint as role systeem ----

insert into recht (rol, entiteit, acties) values
  ('verkoop', 'signing', 'RCU'), ('beheerder', 'signing', 'RCU'), ('systeem', 'signing', 'RCU'),
  ('planning', 'signing', 'R'), ('productie', 'signing', 'R'), ('boekhouding', 'signing', 'R'),
  ('systeem', 'signing_code', 'RCU')
on conflict (rol, entiteit) do nothing;

alter table signing_documents enable row level security;
create policy signing_documents_select on signing_documents for select using (mag('signing','R'));
create policy signing_documents_insert on signing_documents for insert with check (mag('signing','C'));
create policy signing_documents_update on signing_documents for update using (mag('signing','U')) with check (mag('signing','U'));
create policy signing_documents_delete on signing_documents for delete using (mag('signing','U'));

alter table signing_events enable row level security;
create policy signing_events_select on signing_events for select using (mag('signing','R'));
create policy signing_events_insert on signing_events for insert with check (mag('signing','C') or mag('signing','U'));
create policy signing_events_delete on signing_events for delete using (mag('signing','U'));

-- Codes: only the server, under the role systeem. No staff policy at all.
alter table signing_codes enable row level security;
create policy signing_codes_all on signing_codes for all using (mag('signing_code','R')) with check (mag('signing_code','U'));

alter table signing_invalid_attempts enable row level security;
create policy signing_invalid_attempts_all on signing_invalid_attempts for all using (mag('signing_code','R')) with check (mag('signing_code','U'));

grant select, insert, update, delete on signing_documents, signing_codes, signing_events, signing_invalid_attempts to erp_app;

-- Private bucket for signed documents (online and manual).
insert into storage.buckets (id, name, public) values ('signed_documents', 'signed_documents', false)
on conflict (id) do nothing;
