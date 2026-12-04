-- Order status emails: run once in Supabase → SQL Editor.
-- When an order's status changes, Supabase calls the site's `order-status-email` function,
-- which emails the buyer (in their language) and the sellers.

create extension if not exists pg_net with schema extensions;

-- Last order_status the buyer/seller were emailed about. The function only sends when
-- order_status differs from this and then records it, so each change is emailed once.
alter table public.orders add column if not exists status_emailed text;
update public.orders set status_emailed = order_status where status_emailed is null;
alter table public.orders alter column status_emailed set default 'new';

create or replace function public.notify_order_status_change()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  perform net.http_post(
    url := 'https://vvbeautycmr.com/.netlify/functions/order-status-email',
    body := jsonb_build_object('id', new.id),
    headers := '{"Content-Type":"application/json"}'::jsonb,
    timeout_milliseconds := 10000
  );
  return new;
exception when others then
  -- Never block a status update because the notification could not be queued.
  raise warning 'order status email not queued: %', sqlerrm;
  return new;
end;
$$;

revoke all on function public.notify_order_status_change() from public, anon, authenticated;

drop trigger if exists orders_status_email on public.orders;
create trigger orders_status_email
after update of order_status on public.orders
for each row
when (old.order_status is distinct from new.order_status)
execute function public.notify_order_status_change();
