-- One email <-> one mobile number. The app enforces it (service.ts: normalizePhone / assertPhoneFree);
-- this index is the backstop. Compares the last 10 digits, so "+919876543210" and "9876543210" clash.
-- Google sign-in used to store the placeholder 9999999999; clear it first.
update public.customers set phone = null
  where right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 10) = '9999999999' or phone = '';

create unique index if not exists customers_phone_unique_idx
  on public.customers (right(regexp_replace(phone, '\D', '', 'g'), 10))
  where phone is not null and phone <> '';
