-- Every product needs at least one variant: checkout (create_order) orders a
-- variant, and the storefront hides products that have none.
-- This gives products a default "Standard" variant automatically, and switches
-- it off as soon as you add a real shade/variant for that product.

create or replace function public.ensure_default_variant()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.product_variants where product_id = new.id) then
    insert into public.product_variants (product_id, name, sku, sort_order)
    values (new.id, 'Standard', 'auto-default-' || new.id, 0);
  end if;
  return new;
end $$;

drop trigger if exists products_default_variant on public.products;
create trigger products_default_variant after insert on public.products
  for each row execute function public.ensure_default_variant();

create or replace function public.retire_default_variant()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(new.sku, '') not like 'auto-default-%' then
    update public.product_variants set is_active = false
      where product_id = new.product_id and sku like 'auto-default-%' and is_active;
  end if;
  return new;
end $$;

drop trigger if exists variants_retire_default on public.product_variants;
create trigger variants_retire_default after insert on public.product_variants
  for each row execute function public.retire_default_variant();

revoke execute on function public.ensure_default_variant() from public, anon, authenticated;
revoke execute on function public.retire_default_variant() from public, anon, authenticated;

-- SKUs are unique, so each default variant gets 'auto-default-<product id>'.
-- Backfill: existing products with no variant at all
insert into public.product_variants (product_id, name, sku, sort_order)
select p.id, 'Standard', 'auto-default-' || p.id, 0 from public.products p
where not exists (select 1 from public.product_variants v where v.product_id = p.id);
