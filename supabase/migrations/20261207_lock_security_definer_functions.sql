-- Only the server (service_role) may call these; anyone with the public key could before.
revoke execute on function public.allocate_item_batches(text, text, text, integer) from public, anon, authenticated;
revoke execute on function public.release_order_batches(text) from public, anon, authenticated;
revoke execute on function public.set_item_batches(text, jsonb) from public, anon, authenticated;
revoke execute on function public.pincode_coverage() from public, anon, authenticated;
grant execute on function public.allocate_item_batches(text, text, text, integer) to service_role;
grant execute on function public.release_order_batches(text) to service_role;
grant execute on function public.set_item_batches(text, jsonb) to service_role;
grant execute on function public.pincode_coverage() to service_role;
