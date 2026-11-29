-- ===========================================================================
-- 0026 · Stock in grams per product (2026-11-29, Caleb)
--
-- Stock is now one amount per product: grams (ml for the sauce and the Shots),
-- not packs per size. A product that isn't counted (stock_amount null) never
-- sells out, as before. An order takes each pack's grams from its product.
--
-- The website keeps working unchanged: product_sizes.stock is now worked out
-- from the product (how many whole packs of that size are left), so "Sold out"
-- still shows per size. Nobody writes product_sizes.stock any more.
--
--  * product_sizes.amount    grams (or ml) in one pack, from its label (250g → 250)
--  * products.stock_amount   grams on hand; null = not counted
--  * products.low_stock_amount   warn at or below this
--  * product_stock_moves     every change, with reason, order, note, who
--  * admin_set_product_stock / admin_adjust_product_stock   the admin app's buttons
--
-- place_order_core, admin_set_items and order_status_changed are replaced so
-- orders take and give back grams. Safe to run more than once. Run after 0025.
-- ===========================================================================

do $$ begin
  if to_regclass('public.push_subscriptions') is null then raise exception 'run 0025 first'; end if;
end $$;

-- ---------------------------------------------------------------------------
-- Columns
-- ---------------------------------------------------------------------------
alter table public.product_sizes add column if not exists amount integer;
do $$ begin
  alter table public.product_sizes add constraint product_sizes_amount_check check (amount is null or amount > 0);
exception when duplicate_object then null;
end $$;
-- "250g" → 250, "1kg" → 1000, "550ml" → 550; anything else → null (not counted by weight)
create or replace function public.size_amount_from_label(p_label text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select round(case
    when p_label ~* '^\s*[0-9]+(\.[0-9]+)?\s*(kg|l)\s*$' then substring(p_label from '[0-9]+(?:\.[0-9]+)?')::numeric * 1000
    when p_label ~* '^\s*[0-9]+(\.[0-9]+)?\s*(g|ml)\s*$' then substring(p_label from '[0-9]+(?:\.[0-9]+)?')::numeric
  end)::integer;
$$;
update public.product_sizes set amount = public.size_amount_from_label(label) where amount is null;

-- New sizes get theirs from the label too
create or replace function public.size_amount_default()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.amount is null then new.amount := public.size_amount_from_label(new.label); end if;
  return new;
end;
$$;
drop trigger if exists product_sizes_amount_default on public.product_sizes;
create trigger product_sizes_amount_default before insert on public.product_sizes
  for each row execute function public.size_amount_default();

alter table public.products add column if not exists stock_amount integer;
alter table public.products add column if not exists low_stock_amount integer not null default 1000;
do $$ begin
  alter table public.products add constraint products_stock_amount_check check (stock_amount is null or stock_amount >= 0);
exception when duplicate_object then null;
end $$;

-- Packs counted so far become grams
update public.products p set stock_amount = x.total
from (
  select product_id, sum(stock * amount)::int as total
  from public.product_sizes where stock is not null and amount is not null
  group by product_id
) x
where x.product_id = p.id and p.stock_amount is null;

-- ---------------------------------------------------------------------------
-- The log
-- ---------------------------------------------------------------------------
create table if not exists public.product_stock_moves (
  id           bigint generated always as identity primary key,
  product_id   text not null references public.products (id) on update cascade on delete cascade,
  change       integer not null,            -- grams (or ml)
  stock_after  integer,
  reason       public.stock_reason not null,
  order_id     uuid references public.orders (id) on delete set null,
  note         text,
  created_by   uuid references auth.users (id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now()
);
create index if not exists product_stock_moves_product_idx on public.product_stock_moves (product_id, created_at desc);
alter table public.product_stock_moves enable row level security;
drop policy if exists "Admins read the stock log" on public.product_stock_moves;
create policy "Admins read the stock log" on public.product_stock_moves for select to authenticated using ((select public.is_admin()));
revoke all on public.product_stock_moves from anon, authenticated;
grant select on public.product_stock_moves to authenticated;
grant all on public.product_stock_moves to service_role;

-- ---------------------------------------------------------------------------
-- Sizes follow their product: whole packs left (null when not counted)
-- ---------------------------------------------------------------------------
create or replace function public.sync_size_stock(p_product_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform set_config('shweetbrew.derived', '1', true);
  update public.product_sizes s
  set stock = case when p.stock_amount is null or s.amount is null then null else floor(p.stock_amount::numeric / s.amount)::int end
  from public.products p
  where p.id = s.product_id and s.product_id = p_product_id
    and s.stock is distinct from (case when p.stock_amount is null or s.amount is null then null else floor(p.stock_amount::numeric / s.amount)::int end);
  perform set_config('shweetbrew.derived', '', true);
end;
$$;

-- The old per-size log (0006) stays quiet for these worked-out numbers
create or replace function public.log_stock_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text := nullif(current_setting('shweetbrew.stock_reason', true), '');
  v_order  text := nullif(current_setting('shweetbrew.stock_order_id', true), '');
  v_note   text := nullif(current_setting('shweetbrew.stock_note', true), '');
begin
  if coalesce(current_setting('shweetbrew.derived', true), '') = '1' then return new; end if;
  if new.stock is distinct from old.stock then
    insert into public.stock_movements (size_id, change, stock_after, reason, order_id, note)
    values (new.id, coalesce(new.stock, 0) - coalesce(old.stock, 0), new.stock,
      coalesce(v_reason, 'adjustment')::public.stock_reason, v_order::uuid,
      coalesce(v_note, case when new.stock is null then 'Stock tracking turned off' when old.stock is null then 'Stock tracking turned on' end));
  end if;
  return new;
end;
$$;

-- Every change to a product's grams: logged, and its sizes follow
create or replace function public.product_stock_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text := nullif(current_setting('shweetbrew.stock_reason', true), '');
  v_order  text := nullif(current_setting('shweetbrew.stock_order_id', true), '');
  v_note   text := nullif(current_setting('shweetbrew.stock_note', true), '');
begin
  if new.stock_amount is distinct from old.stock_amount then
    insert into public.product_stock_moves (product_id, change, stock_after, reason, order_id, note)
    values (new.id, coalesce(new.stock_amount, 0) - coalesce(old.stock_amount, 0), new.stock_amount,
      coalesce(v_reason, 'adjustment')::public.stock_reason, v_order::uuid,
      coalesce(v_note, case when new.stock_amount is null then 'Counting stopped' when old.stock_amount is null then 'Counting started' end));
    perform public.sync_size_stock(new.id);
  end if;
  return null;
end;
$$;
drop trigger if exists products_stock_changed on public.products;
create trigger products_stock_changed after update of stock_amount on public.products
  for each row execute function public.product_stock_changed();

-- A new size, or a size's grams changed: its packs left follow too
create or replace function public.size_amount_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.sync_size_stock(new.product_id);
  return null;
end;
$$;
drop trigger if exists product_sizes_amount_changed on public.product_sizes;
create trigger product_sizes_amount_changed after insert or update of amount on public.product_sizes
  for each row execute function public.size_amount_changed();

do $$ declare r record; begin
  for r in select id from public.products loop perform public.sync_size_stock(r.id); end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Orders take grams (place_order_core as in 0018, with the stock part changed)
-- ---------------------------------------------------------------------------
create or replace function public.place_order_core(p_order jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin     boolean := public.is_admin();
  v_name      text := left(trim(coalesce(p_order ->> 'name', '')), 120);
  v_phone     text := nullif(left(trim(coalesce(p_order ->> 'phone', '')), 30), '');
  v_email     text := nullif(left(trim(coalesce(p_order ->> 'email', '')), 200), '');
  v_zone_id   text := p_order ->> 'zone_id';
  v_lang      text := case when p_order ->> 'language' = 'he' then 'he' else 'en' end;
  v_source    text := coalesce(p_order ->> 'source', 'website');
  v_req_date  date;
  v_zone      public.delivery_zones%rowtype;
  v_line      record;
  v_subtotal  numeric(10, 2) := 0;
  v_fee       numeric(10, 2);
  v_total     numeric(10, 2);
  v_order     public.orders%rowtype;
  v_count     integer;
  v_method    text := nullif(trim(coalesce(p_order ->> 'payment_method', '')), '');
begin
  -- Customer details
  if length(v_name) < 2 then raise exception 'INVALID_INPUT:name'; end if;
  if v_phone is not null and v_phone !~ '^\+?[0-9][0-9 ()\-]{6,24}$' then raise exception 'INVALID_INPUT:phone'; end if;
  if v_email is not null and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'INVALID_INPUT:email'; end if;
  if v_phone is null and v_email is null then raise exception 'INVALID_INPUT:email'; end if;
  if not v_admin and v_source <> 'website' then v_source := 'website'; end if;
  if v_source not in ('website', 'whatsapp', 'phone', 'admin') then raise exception 'INVALID_INPUT:source'; end if;

  select * into v_zone from public.delivery_zones where id = v_zone_id and is_active;
  if not found then raise exception 'INVALID_INPUT:zone_id'; end if;

  if v_method is not null and (
       v_method not in ('bit_paybox', 'bit', 'paybox', 'bank_transfer', 'cash')
       or (not v_admin and (v_method in ('bit', 'paybox') or (v_method = 'cash' and v_zone.id <> 'modiin')))
     ) then
    raise exception 'INVALID_INPUT:payment_method';
  end if;

  begin
    v_req_date := (p_order ->> 'requested_delivery_date')::date;
  exception when others then
    v_req_date := null;
  end;
  if v_req_date is not null and v_req_date < (now() at time zone 'Asia/Jerusalem')::date then
    v_req_date := null;
  end if;

  -- Flood guard: at most 5 website orders per phone number or email in 10 minutes
  if not v_admin then
    select count(*) into v_count
    from public.orders
    where (phone = v_phone or lower(email) = lower(v_email))
      and created_at > now() - interval '10 minutes';
    if v_count >= 5 then raise exception 'TOO_MANY_ORDERS'; end if;
  end if;

  -- Cart lines
  if jsonb_typeof(p_order -> 'items') is distinct from 'array'
     or jsonb_array_length(p_order -> 'items') = 0
     or jsonb_array_length(p_order -> 'items') > 60 then
    raise exception 'INVALID_INPUT:items';
  end if;

  create temporary table if not exists _cart2 (
    size_id uuid, product_id text, product_name text, category_name text,
    size_label text, unit_price numeric(10, 2), amount integer, quantity integer
  ) on commit drop;
  truncate pg_temp._cart2;

  for v_line in
    select i.product_id, i.size, sum(i.quantity)::int as quantity
    from jsonb_to_recordset(p_order -> 'items') as i (product_id text, size text, quantity int)
    group by i.product_id, i.size
    order by i.product_id, i.size
  loop
    if v_line.product_id is null or v_line.size is null
       or v_line.quantity is null or v_line.quantity < 1 or v_line.quantity > 200 then
      raise exception 'INVALID_INPUT:items';
    end if;

    insert into pg_temp._cart2
    select ps.id, p.id, p.name_en, c.name_en, ps.label, ps.price, ps.amount, v_line.quantity
    from public.product_sizes ps
    join public.products p on p.id = ps.product_id
    join public.categories c on c.id = p.category_id
    where ps.product_id = v_line.product_id
      and ps.label = v_line.size
      and ps.is_active and p.is_available and c.is_active;

    if not found then
      raise exception 'UNAVAILABLE:%:%', v_line.product_id, v_line.size;
    end if;
  end loop;

  -- Lock the products in a fixed order, so two orders for the last grams queue up
  perform 1 from public.products where id in (select product_id from pg_temp._cart2) order by id for update;

  -- Enough grams for everything of each product in this order?
  for v_line in
    select c.product_id, sum(c.quantity * c.amount)::int as need, p.stock_amount,
           (array_agg(c.size_label order by c.amount desc))[1] as label, max(c.amount) as amount
    from pg_temp._cart2 c join public.products p on p.id = c.product_id
    where p.stock_amount is not null and c.amount is not null
    group by c.product_id, p.stock_amount
  loop
    if v_line.need > v_line.stock_amount then
      raise exception 'OUT_OF_STOCK:%:%:%', v_line.product_id, v_line.label, floor(v_line.stock_amount::numeric / v_line.amount)::int;
    end if;
  end loop;

  for v_line in select * from pg_temp._cart2 loop
    v_subtotal := v_subtotal + v_line.unit_price * v_line.quantity;
  end loop;

  if not v_admin and v_subtotal < v_zone.min_order then
    raise exception 'BELOW_MINIMUM:%', v_zone.min_order;
  end if;

  v_fee := v_zone.fee;
  v_total := v_subtotal + coalesce(v_fee, 0);

  insert into public.orders (
    user_id, source, customer_name, phone, email, zone_id, zone_name,
    city, street, apartment, notes, language,
    subtotal, delivery_fee, total, requested_delivery_date, payment_method
  ) values (
    (select auth.uid()), v_source, v_name, v_phone, v_email, v_zone.id, v_zone.name_en,
    nullif(left(trim(coalesce(p_order ->> 'city', '')), 120), ''),
    nullif(left(trim(coalesce(p_order ->> 'street', '')), 200), ''),
    nullif(left(trim(coalesce(p_order ->> 'apartment', '')), 120), ''),
    nullif(left(trim(coalesce(p_order ->> 'notes', '')), 1000), ''),
    v_lang, v_subtotal, v_fee, v_total, v_req_date, v_method
  )
  returning * into v_order;

  -- stock_taken (packs) is filled by order_item_before_insert (0024): sizes of counted products have a stock
  insert into public.order_items (order_id, product_id, size_id, product_name, category_name, size_label, unit_price, quantity)
  select v_order.id, product_id, size_id, product_name, category_name, size_label, unit_price, quantity
  from pg_temp._cart2;

  -- Take the grams (logged by product_stock_changed)
  perform set_config('shweetbrew.stock_reason', 'order', true);
  perform set_config('shweetbrew.stock_order_id', v_order.id::text, true);
  perform set_config('shweetbrew.stock_note', 'Order ' || v_order.reference, true);
  update public.products p set stock_amount = p.stock_amount - x.need
  from (select product_id, sum(quantity * amount)::int as need from pg_temp._cart2 where amount is not null group by product_id) x
  where p.id = x.product_id and p.stock_amount is not null;
  perform set_config('shweetbrew.stock_reason', '', true);
  perform set_config('shweetbrew.stock_order_id', '', true);
  perform set_config('shweetbrew.stock_note', '', true);

  return jsonb_build_object(
    'id', v_order.id,
    'reference', v_order.reference,
    'status', v_order.status,
    'subtotal', v_order.subtotal,
    'delivery_fee', v_order.delivery_fee,
    'total', v_order.total,
    'created_at', v_order.created_at,
    'payment_method', v_order.payment_method
  );
end;
$$;
revoke all on function public.place_order_core(jsonb) from public, anon, authenticated;
grant execute on function public.place_order_core(jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- Cancelling gives back the grams the order took; reopening takes them again
-- (as in 0024, in grams)
-- ---------------------------------------------------------------------------
create or replace function public.order_status_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_restock boolean := coalesce(current_setting('shweetbrew.no_restock', true), '') <> '1';
begin
  if tg_op = 'INSERT' then
    insert into public.order_status_history (order_id, from_status, to_status) values (new.id, null, new.status);
    return new;
  end if;
  if new.status is not distinct from old.status then return new; end if;

  insert into public.order_status_history (order_id, from_status, to_status) values (new.id, old.status, new.status);

  if new.status = 'cancelled' and old.status <> 'cancelled' then
    perform set_config('shweetbrew.stock_reason', 'order_cancelled', true);
    perform set_config('shweetbrew.stock_order_id', new.id::text, true);
    perform set_config('shweetbrew.stock_note', 'Order ' || new.reference || ' cancelled', true);
    if v_restock then
      update public.products p set stock_amount = p.stock_amount + x.back
      from (
        select oi.product_id, sum(oi.stock_taken * s.amount)::int as back
        from public.order_items oi join public.product_sizes s on s.id = oi.size_id
        where oi.order_id = new.id and oi.stock_taken > 0 and s.amount is not null
        group by oi.product_id
      ) x
      where p.id = x.product_id and p.stock_amount is not null;
    end if;
    update public.order_items set stock_taken = 0 where order_id = new.id and stock_taken > 0;

  elsif old.status = 'cancelled' and new.status <> 'cancelled' then
    -- Take it again (products_stock_amount_check raises if there isn't enough left)
    perform set_config('shweetbrew.stock_reason', 'order_restored', true);
    perform set_config('shweetbrew.stock_order_id', new.id::text, true);
    perform set_config('shweetbrew.stock_note', 'Order ' || new.reference || ' reopened', true);
    update public.products p set stock_amount = p.stock_amount - x.need
    from (
      select oi.product_id, sum(oi.quantity * s.amount)::int as need
      from public.order_items oi join public.product_sizes s on s.id = oi.size_id
      where oi.order_id = new.id and s.amount is not null
      group by oi.product_id
    ) x
    where p.id = x.product_id and p.stock_amount is not null;
    update public.order_items oi set stock_taken = oi.quantity
    from public.product_sizes s join public.products p on p.id = s.product_id
    where oi.order_id = new.id and s.id = oi.size_id and s.amount is not null and p.stock_amount is not null;
  end if;

  perform set_config('shweetbrew.stock_reason', '', true);
  perform set_config('shweetbrew.stock_order_id', '', true);
  perform set_config('shweetbrew.stock_note', '', true);
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Changing an order's items (as in 0024, in grams)
-- ---------------------------------------------------------------------------
create or replace function public.admin_set_items(p_order_id uuid, p_items jsonb, p_version integer)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.orders%rowtype := public.admin_lock_order(p_order_id, p_version);
  v_line record;
  v_old jsonb;
  v_sub numeric(10, 2);
begin
  if v.status = 'cancelled' then raise exception 'INVALID_INPUT:cancelled'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 60 then
    raise exception 'INVALID_INPUT:items';
  end if;

  select coalesce(jsonb_object_agg(size_id::text, unit_price), '{}') into v_old
  from (select distinct on (size_id) size_id, unit_price from public.order_items where order_id = v.id and size_id is not null) x;

  create temporary table if not exists _items (size_id uuid, product_id text, name_en text, cat text, label text, price numeric(10, 2), amount integer, qty integer) on commit drop;
  truncate pg_temp._items;
  insert into pg_temp._items
  select ps.id, p.id, p.name_en, c.name_en, ps.label, ps.price, ps.amount, x.qty
  from (select (i ->> 'size_id')::uuid as size_id, sum((i ->> 'quantity')::int)::int as qty from jsonb_array_elements(p_items) i group by 1) x
  join public.product_sizes ps on ps.id = x.size_id
  join public.products p on p.id = ps.product_id
  join public.categories c on c.id = p.category_id;
  if (select count(*) from pg_temp._items) <> (select count(distinct i ->> 'size_id') from jsonb_array_elements(p_items) i)
     or exists (select 1 from pg_temp._items where qty is null or qty < 1 or qty > 200) then
    raise exception 'INVALID_INPUT:items';
  end if;

  -- Lock every product involved, old and new, in a fixed order
  perform 1 from public.products
  where id in (select product_id from pg_temp._items union select product_id from public.order_items where order_id = v.id)
  order by id for update;

  perform set_config('shweetbrew.stock_order_id', v.id::text, true);
  perform set_config('shweetbrew.stock_note', 'Order ' || v.reference || ' changed', true);

  -- Give back what the old lines took
  perform set_config('shweetbrew.stock_reason', 'order_cancelled', true);
  update public.products p set stock_amount = p.stock_amount + x.back
  from (
    select oi.product_id, sum(oi.stock_taken * s.amount)::int as back
    from public.order_items oi join public.product_sizes s on s.id = oi.size_id
    where oi.order_id = v.id and oi.stock_taken > 0 and s.amount is not null
    group by oi.product_id
  ) x
  where p.id = x.product_id and p.stock_amount is not null;
  delete from public.order_items where order_id = v.id;

  -- Enough for the new lines?
  for v_line in
    select i.product_id, sum(i.qty * i.amount)::int as need, p.stock_amount,
           (array_agg(i.label order by i.amount desc))[1] as label, max(i.amount) as amount
    from pg_temp._items i join public.products p on p.id = i.product_id
    where p.stock_amount is not null and i.amount is not null
    group by i.product_id, p.stock_amount
  loop
    if v_line.need > v_line.stock_amount then
      raise exception 'OUT_OF_STOCK:%:%:%', v_line.product_id, v_line.label, floor(v_line.stock_amount::numeric / v_line.amount)::int;
    end if;
  end loop;

  -- The new lines: they keep the customer's price where the size stays
  perform set_config('shweetbrew.items_manual', '1', true);
  insert into public.order_items (order_id, product_id, size_id, product_name, category_name, size_label, unit_price, quantity, stock_taken)
  select v.id, i.product_id, i.size_id, i.name_en, i.cat, i.label, coalesce((v_old ->> i.size_id::text)::numeric, i.price), i.qty,
         case when p.stock_amount is not null and i.amount is not null then i.qty else 0 end
  from pg_temp._items i join public.products p on p.id = i.product_id;
  perform set_config('shweetbrew.items_manual', '', true);

  perform set_config('shweetbrew.stock_reason', 'order', true);
  update public.products p set stock_amount = p.stock_amount - x.need
  from (select product_id, sum(qty * amount)::int as need from pg_temp._items where amount is not null group by product_id) x
  where p.id = x.product_id and p.stock_amount is not null;
  perform set_config('shweetbrew.stock_reason', '', true);
  perform set_config('shweetbrew.stock_order_id', '', true);
  perform set_config('shweetbrew.stock_note', '', true);

  select sum(line_total) into v_sub from public.order_items where order_id = v.id;
  update public.orders set subtotal = v_sub, total = v_sub + coalesce(delivery_fee, 0)
  where id = v.id returning * into v;
  return v;
end;
$$;

-- ---------------------------------------------------------------------------
-- The admin app's stock buttons
-- ---------------------------------------------------------------------------
-- Count: the grams on hand now (null stops counting: it never sells out)
create or replace function public.admin_set_product_stock(p_product_id text, p_amount integer, p_note text default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare v integer;
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN' using errcode = '42501'; end if;
  if p_amount is not null and p_amount < 0 then raise exception 'INVALID_INPUT:amount'; end if;
  perform set_config('shweetbrew.stock_reason', 'correction', true);
  perform set_config('shweetbrew.stock_note', coalesce(p_note, ''), true);
  update public.products set stock_amount = p_amount where id = p_product_id returning stock_amount into v;
  if not found then raise exception 'INVALID_INPUT:product_id'; end if;
  perform set_config('shweetbrew.stock_reason', '', true);
  perform set_config('shweetbrew.stock_note', '', true);
  return v;
end;
$$;

-- Add (a new batch) or remove (broken, tasting, …) grams
create or replace function public.admin_adjust_product_stock(p_product_id text, p_change integer, p_reason public.stock_reason default 'adjustment', p_note text default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare v integer;
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN' using errcode = '42501'; end if;
  if p_reason in ('order', 'order_cancelled', 'order_restored') then raise exception 'INVALID_INPUT:reason'; end if;
  if p_change is null or p_change = 0 then raise exception 'INVALID_INPUT:change'; end if;
  select stock_amount into v from public.products where id = p_product_id for update;
  if not found then raise exception 'INVALID_INPUT:product_id'; end if;
  if v is null then raise exception 'NOT_COUNTED'; end if;
  if v + p_change < 0 then raise exception 'OUT_OF_STOCK:%', v; end if;
  perform set_config('shweetbrew.stock_reason', p_reason::text, true);
  perform set_config('shweetbrew.stock_note', coalesce(p_note, ''), true);
  update public.products set stock_amount = stock_amount + p_change where id = p_product_id returning stock_amount into v;
  perform set_config('shweetbrew.stock_reason', '', true);
  perform set_config('shweetbrew.stock_note', '', true);
  return v;
end;
$$;

-- The per-size buttons (0006, 0024) are retired: sizes follow their product now
create or replace function public.admin_adjust_stock(p_size_id uuid, p_change integer, p_reason public.stock_reason default 'adjustment', p_note text default null)
returns integer language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN' using errcode = '42501'; end if;
  raise exception 'INVALID_INPUT:use_admin_adjust_product_stock';
end;
$$;
create or replace function public.admin_set_stock(p_size_id uuid, p_stock integer, p_note text default null)
returns integer language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN' using errcode = '42501'; end if;
  raise exception 'INVALID_INPUT:use_admin_set_product_stock';
end;
$$;

-- Nobody writes the stock numbers directly: only through the functions above
revoke update on public.product_sizes from authenticated;
grant update (label, weight, price, low_stock_threshold, is_active, sort_order, amount) on public.product_sizes to authenticated;
revoke update on public.products from authenticated;
grant update (category_id, name_en, name_he, description_en, description_he, tagline_en, tagline_he, image, spice_level,
  is_kosher, is_available, unavailable_reason, nutrition, ingredients_en, ingredients_he, allergens_en, allergens_he,
  sort_order, low_stock_amount) on public.products to authenticated;

revoke all on function public.sync_size_stock(text) from public, anon, authenticated;
revoke all on function public.product_stock_changed() from public, anon, authenticated;
revoke all on function public.size_amount_changed() from public, anon, authenticated;
revoke all on function public.admin_set_product_stock(text, integer, text) from public, anon;
revoke all on function public.admin_adjust_product_stock(text, integer, public.stock_reason, text) from public, anon;
grant execute on function public.admin_set_product_stock(text, integer, text) to authenticated, service_role;
grant execute on function public.admin_adjust_product_stock(text, integer, public.stock_reason, text) to authenticated, service_role;
revoke all on function public.size_amount_default() from public, anon, authenticated;
grant execute on function public.size_amount_from_label(text) to authenticated, service_role;
