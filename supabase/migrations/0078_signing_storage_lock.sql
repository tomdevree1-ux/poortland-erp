-- 0078 A signed document in storage can never be overwritten or deleted (TS-05 section 6).
create or replace function signed_documents_storage_guard() returns trigger
language plpgsql set search_path = public, storage as $$
begin
  if (tg_op = 'DELETE' and old.bucket_id = 'signed_documents')
    or (tg_op = 'UPDATE' and (old.bucket_id = 'signed_documents' or new.bucket_id = 'signed_documents')) then
    raise exception 'Signed documents cannot be changed or deleted' using errcode = 'P0001';
  end if;
  return coalesce(new, old);
end; $$;
revoke execute on function signed_documents_storage_guard() from public, anon, authenticated;
create trigger trg_signed_documents_storage_guard before update or delete on storage.objects
  for each row execute function signed_documents_storage_guard();
