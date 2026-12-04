-- Product likes and customer reviews (already applied to the live project; kept here for reference).
-- Signed-in customers can like a product once and leave one review per product.
-- Like totals and reviews are public; who liked what is private.

create table if not exists public.product_likes (
  product_slug text not null check (length(product_slug) between 1 and 120),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (product_slug, user_id)
);
alter table public.product_likes enable row level security;

drop policy if exists "own likes" on public.product_likes;
create policy "own likes" on public.product_likes for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "admin all likes" on public.product_likes;
create policy "admin all likes" on public.product_likes for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create table if not exists public.product_reviews (
  id uuid primary key default gen_random_uuid(),
  product_slug text not null check (length(product_slug) between 1 and 120),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  author_name text not null check (length(btrim(author_name)) between 1 and 60),
  rating smallint not null check (rating between 1 and 5),
  body text not null check (length(btrim(body)) between 3 and 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_slug, user_id)
);
create index if not exists product_reviews_slug_idx on public.product_reviews (product_slug, created_at desc);
alter table public.product_reviews enable row level security;

drop policy if exists "public read reviews" on public.product_reviews;
create policy "public read reviews" on public.product_reviews for select to anon, authenticated using (true);
drop policy if exists "own reviews insert" on public.product_reviews;
create policy "own reviews insert" on public.product_reviews for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists "own reviews update" on public.product_reviews;
create policy "own reviews update" on public.product_reviews for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "own reviews delete" on public.product_reviews;
create policy "own reviews delete" on public.product_reviews for delete to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists "admin all reviews" on public.product_reviews;
create policy "admin all reviews" on public.product_reviews for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop trigger if exists product_reviews_updated_at on public.product_reviews;
create trigger product_reviews_updated_at before update on public.product_reviews
  for each row execute function public.set_updated_at();

-- Public totals per product: likes, number of reviews and average rating.
create or replace function public.product_stats()
returns table (product_slug text, likes bigint, reviews bigint, rating numeric)
language sql stable security definer set search_path = public as $$
  with s as (
    select l.product_slug from public.product_likes l
    union select r.product_slug from public.product_reviews r
  )
  select s.product_slug,
    (select count(*) from public.product_likes l where l.product_slug = s.product_slug),
    (select count(*) from public.product_reviews r where r.product_slug = s.product_slug),
    (select round(avg(r.rating), 1) from public.product_reviews r where r.product_slug = s.product_slug)
  from s;
$$;
revoke all on function public.product_stats() from public;
grant execute on function public.product_stats() to anon, authenticated;

grant select, insert, delete on public.product_likes to authenticated;
grant select on public.product_reviews to anon;
grant select, insert, update, delete on public.product_reviews to authenticated;
