-- ===========================================================================
-- 0024 · The admin app (2026-11-26)
--
-- What the admin app may do is decided here, not by which buttons it shows.
--
--  1. An admin is someone with role 'admin' who signed in with the two-step
--     code (aal2) and whose login still exists. "Log out everywhere" deletes
--     the logins, so it works at once, not when the token expires.
--  2. Orders are changed only through admin_* functions. Each takes the
--     order's version: if someone else changed the order since you opened it,
--     the change is refused with CHANGED:<version> instead of overwriting.
--     Nobody can delete an order or an order line; cancel instead.
--  3. Orders remember the Wednesday they're made (production_date), when they
--     were first marked paid, when refunded, and who logged them by hand.
--     Orders an admin logs are no longer tied to the admin's own account.
--  4. Order lines remember how many packs they took from stock
--     (stock_taken), so cancelling gives back exactly that, and the product's
--     Hebrew name (the Hebrew emails and the app use it).
--  5. Stock: adding or removing packs on a size that isn't counted is
--     refused (it used to start counting by itself). Products, sizes,
--     categories and areas can't be deleted (switch them off instead).
--  6. A log of who changed what (audit_log). Personal details are logged as
--     "changed", never their values, so deleting someone's details stays
--     complete.
--
-- Needs auth.sessions (every Supabase project has it). Safe to run more than
-- once. Run with 0001 to 0023 in place.
-- ===========================================================================

do $$ begin
  if to_regprocedure('public.place_order_core(jsonb)') is null or to_regclass('auth.sessions') is null then
    raise exception 'run 0001 to 0023 first (and this must be a Supabase database)';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 1. Who is an admin
-- ---------------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    join auth.sessions s on s.user_id = p.id
    where p.id = (select auth.uid())
      and p.role = 'admin'
      and coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2'
      and s.id = nullif((select auth.jwt()) ->> 'session_id', '')::uuid
      and (s.not_after is null or s.not_after > now())
  );
$$;

-- ---------------------------------------------------------------------------
-- 3 + 4. New columns
-- ---------------------------------------------------------------------------
alter table public.orders add column if not exists version integer not null default 1;
alter table public.orders add column if not exists production_date date;             -- the Wednesday it's made
alter table public.orders add column if not exists created_by uuid references auth.users (id) on delete set null; -- admin who logged it
alter table public.orders add column if not exists request_id uuid;                   -- the app's id for a hand-logged order, so a retry can't add it twice
alter table public.orders add column if not exists paid_at timestamptz;               -- first time it was marked paid
alter table public.orders add column if not exists refunded_at timestamptz;
create unique index if not exists orders_request_id_key on public.orders (request_id);
create index if not exists orders_production_date_idx on public.orders (production_date);

alter table public.order_items add column if not exists stock_taken integer not null default 0;
alter table public.order_items add column if not exists product_name_he text;
alter table public.order_items add column if not exists category_name_he text;
do $$ begin
  alter table public.order_items add constraint order_items_stock_taken_check check (stock_taken >= 0);
exception when duplicate_object then null;
end $$;

-- The Wednesday an order placed at p_at is made on: this week's until Tuesday 12:00 Israel time, then next week's
create or replace function public.production_wednesday(p_at timestamptz default now())
returns date
language plpgsql
stable
set search_path = ''
as $$
declare
  v_local timestamp := p_at at time zone 'Asia/Jerusalem';
  v_day   date := v_local::date;
  v_ahead integer := (3 - extract(dow from v_local)::integer + 7) % 7;  -- 0 on Wednesday
begin
  if v_ahead = 0 or (v_ahead = 1 and extract(hour from v_local) >= 12) then
    v_ahead := v_ahead + 7;
  end if;
  return v_day + v_ahead;
end;
$$;

-- New orders: the Wednesday, the version, and who logged it
create or replace function public.order_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.version := 1;
  new.production_date := coalesce(new.production_date, public.production_wednesday(coalesce(new.created_at, now())));
  if public.is_admin() then
    new.created_by := (select auth.uid());
    new.user_id := null; -- an order logged for a customer is not the admin's own
  end if;
  return new;
end;
$$;
drop trigger if exists orders_before_insert on public.orders;
create trigger orders_before_insert before insert on public.orders
  for each row execute function public.order_before_insert();

-- Every change: a new version; paid and refunded times
create or replace function public.order_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.version := old.version + 1;
  if new.payment_status = 'paid' and old.payment_status is distinct from 'paid' then
    new.paid_at := coalesce(old.paid_at, now());
  end if;
  if new.payment_status = 'refunded' and old.payment_status is distinct from 'refunded' then
    new.refunded_at := now();
  end if;
  return new;
end;
$$;
drop trigger if exists orders_version on public.orders;
create trigger orders_version before update on public.orders
  for each row execute function public.order_before_update();

-- New order lines: Hebrew names, and the packs taken when the size is counted.
-- place_order_core adds the lines, then takes the stock, in one transaction.
-- The admin functions below set stock_taken themselves (shweetbrew.items_manual).
create or replace function public.order_item_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.product_id is not null then
    select p.name_he, c.name_he into new.product_name_he, new.category_name_he
    from public.products p join public.categories c on c.id = p.category_id
    where p.id = new.product_id;
  end if;
  if coalesce(current_setting('shweetbrew.items_manual', true), '') <> '1' then
    new.stock_taken := case
      when exists (select 1 from public.product_sizes s where s.id = new.size_id and s.stock is not null) then new.quantity
      else 0 end;
  end if;
  return new;
end;
$$;
drop trigger if exists order_items_before_insert on public.order_items;
create trigger order_items_before_insert before insert on public.order_items
  for each row execute function public.order_item_before_insert();

-- Fill in what we can for orders placed before this
update public.orders set production_date = public.production_wednesday(created_at) where production_date is null;
update public.orders set paid_at = coalesce(updated_at, created_at) where payment_status = 'paid' and paid_at is null;
update public.order_items oi set product_name_he = p.name_he, category_name_he = c.name_he
from public.products p join public.categories c on c.id = p.category_id
where p.id = oi.product_id and oi.product_name_he is null;
-- Packs still taken: what the stock log says each order took, gave back and took again
update public.order_items oi set stock_taken = greatest(0, least(oi.quantity, x.taken))
from (
  select m.order_id, m.size_id, -sum(m.change)::integer as taken
  from public.stock_movements m
  where m.order_id is not null and m.reason in ('order', 'order_cancelled', 'order_restored')
  group by m.order_id, m.size_id
) x
where x.order_id = oi.order_id and x.size_id = oi.size_id and oi.stock_taken = 0;

-- ---------------------------------------------------------------------------
-- Status changes (replaces 0007's): cancelling gives back exactly the packs the
-- order took, unless the admin says they're gone (shweetbrew.no_restock = '1').
-- Reopening takes them again for sizes that are counted now.
-- ---------------------------------------------------------------------------
create or replace function public.order_status_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item record;
  v_restock boolean := coalesce(current_setting('shweetbrew.no_restock', true), '') <> '1';
begin
  if tg_op = 'INSERT' then
    insert into public.order_status_history (order_id, from_status, to_status)
    values (new.id, null, new.status);
    return new;
  end if;

  if new.status is not distinct from old.status then
    return new;
  end if;

  insert into public.order_status_history (order_id, from_status, to_status)
  values (new.id, old.status, new.status);

  if new.status = 'cancelled' and old.status <> 'cancelled' then
    perform set_config('shweetbrew.stock_reason', 'order_cancelled', true);
    perform set_config('shweetbrew.stock_order_id', new.id::text, true);
    perform set_config('shweetbrew.stock_note', 'Order ' || new.reference || ' cancelled', true);
    if v_restock then
      for v_item in
        select size_id, sum(stock_taken)::int as qty
        from public.order_items
        where order_id = new.id and size_id is not null and stock_taken > 0
        group by size_id
        order by size_id
      loop
        update public.product_sizes set stock = stock + v_item.qty
        where id = v_item.size_id and stock is not null;
      end loop;
    end if;
    update public.order_items set stock_taken = 0 where order_id = new.id and stock_taken > 0;

  elsif old.status = 'cancelled' and new.status <> 'cancelled' then
    -- Take it again (the stock >= 0 check raises if there isn't enough left)
    perform set_config('shweetbrew.stock_reason', 'order_restored', true);
    perform set_config('shweetbrew.stock_order_id', new.id::text, true);
    perform set_config('shweetbrew.stock_note', 'Order ' || new.reference || ' reopened', true);
    for v_item in
      select oi.size_id, sum(oi.quantity)::int as qty
      from public.order_items oi
      join public.product_sizes s on s.id = oi.size_id and s.stock is not null
      where oi.order_id = new.id
      group by oi.size_id
      order by oi.size_id
    loop
      update public.product_sizes set stock = stock - v_item.qty where id = v_item.size_id;
    end loop;
    update public.order_items oi set stock_taken = oi.quantity
    from public.product_sizes s
    where oi.order_id = new.id and s.id = oi.size_id and s.stock is not null;
  end if;

  perform set_config('shweetbrew.stock_reason', '', true);
  perform set_config('shweetbrew.stock_order_id', '', true);
  perform set_config('shweetbrew.stock_note', '', true);
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Changing orders (admins only, with the version they saw)
-- ---------------------------------------------------------------------------

-- Internal: the order, locked, after checking admin and version
create or replace function public.admin_lock_order(p_order_id uuid, p_version integer)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.orders%rowtype;
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN' using errcode = '42501'; end if;
  select * into v from public.orders where id = p_order_id for update;
  if not found then raise exception 'INVALID_INPUT:order'; end if;
  if p_version is not null and v.version <> p_version then
    raise exception 'CHANGED:%', v.version;
  end if;
  return v;
end;
$$;

-- Status. Cancelling: p_restock false when the packs are gone (spoiled, already delivered).
create or replace function public.admin_set_status(p_order_id uuid, p_status public.order_status, p_version integer, p_restock boolean default true)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.orders%rowtype := public.admin_lock_order(p_order_id, p_version);
begin
  if v.status = p_status then return v; end if;
  perform set_config('shweetbrew.no_restock', case when p_restock then '' else '1' end, true);
  update public.orders set status = p_status where id = v.id returning * into v;
  perform set_config('shweetbrew.no_restock', '', true);
  return v;
end;
$$;

-- Payment. Marking paid emails the customer (order-emails), so the app asks first.
create or replace function public.admin_set_payment(p_order_id uuid, p_status public.payment_status, p_version integer, p_method text default null)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.orders%rowtype := public.admin_lock_order(p_order_id, p_version);
begin
  if p_method is not null and p_method not in ('bit_paybox', 'bit', 'paybox', 'bank_transfer', 'cash') then
    raise exception 'INVALID_INPUT:payment_method';
  end if;
  update public.orders set payment_status = p_status, payment_method = coalesce(p_method, payment_method)
  where id = v.id returning * into v;
  return v;
end;
$$;

-- Details: any of name, phone, email, zone_id, city, street, apartment, notes,
-- admin_notes, scheduled_delivery_date, production_date, delivery_fee, language.
-- A new area brings its fee unless delivery_fee is given too. The total follows.
create or replace function public.admin_update_order(p_order_id uuid, p_changes jsonb, p_version integer)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.orders%rowtype := public.admin_lock_order(p_order_id, p_version);
  v_zone public.delivery_zones%rowtype;
  v_fee numeric(10, 2) := v.delivery_fee;
  k text;
  t text;
begin
  for k in select jsonb_object_keys(p_changes) loop
    if k not in ('customer_name', 'phone', 'email', 'zone_id', 'city', 'street', 'apartment', 'notes', 'admin_notes',
                 'scheduled_delivery_date', 'production_date', 'delivery_fee', 'language') then
      raise exception 'INVALID_INPUT:%', k;
    end if;
  end loop;
  -- text fields: trimmed, empty = none
  t := nullif(trim(coalesce(p_changes ->> 'customer_name', v.customer_name)), '');
  if t is null or length(t) < 2 then raise exception 'INVALID_INPUT:customer_name'; end if;
  if p_changes ? 'phone' and nullif(trim(p_changes ->> 'phone'), '') !~ '^\+?[0-9][0-9 ()\-]{6,24}$' then raise exception 'INVALID_INPUT:phone'; end if;
  if p_changes ? 'email' and nullif(trim(p_changes ->> 'email'), '') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'INVALID_INPUT:email'; end if;
  if p_changes ? 'language' and p_changes ->> 'language' not in ('en', 'he') then raise exception 'INVALID_INPUT:language'; end if;
  if p_changes ? 'zone_id' and p_changes ->> 'zone_id' is distinct from v.zone_id then
    select * into v_zone from public.delivery_zones where id = p_changes ->> 'zone_id';
    if not found then raise exception 'INVALID_INPUT:zone_id'; end if;
    v_fee := v_zone.fee;
  end if;
  if p_changes ? 'delivery_fee' then
    v_fee := (p_changes ->> 'delivery_fee')::numeric; -- null = to arrange
    if v_fee < 0 then raise exception 'INVALID_INPUT:delivery_fee'; end if;
  end if;

  update public.orders o set
    customer_name = t,
    phone = case when p_changes ? 'phone' then nullif(left(trim(p_changes ->> 'phone'), 30), '') else o.phone end,
    email = case when p_changes ? 'email' then nullif(left(trim(p_changes ->> 'email'), 200), '') else o.email end,
    zone_id = case when p_changes ? 'zone_id' then p_changes ->> 'zone_id' else o.zone_id end,
    zone_name = case when p_changes ? 'zone_id' and v_zone.id is not null then v_zone.name_en else o.zone_name end,
    city = case when p_changes ? 'city' then nullif(left(trim(p_changes ->> 'city'), 120), '') else o.city end,
    street = case when p_changes ? 'street' then nullif(left(trim(p_changes ->> 'street'), 200), '') else o.street end,
    apartment = case when p_changes ? 'apartment' then nullif(left(trim(p_changes ->> 'apartment'), 120), '') else o.apartment end,
    notes = case when p_changes ? 'notes' then nullif(left(trim(p_changes ->> 'notes'), 1000), '') else o.notes end,
    admin_notes = case when p_changes ? 'admin_notes' then nullif(left(trim(p_changes ->> 'admin_notes'), 2000), '') else o.admin_notes end,
    scheduled_delivery_date = case when p_changes ? 'scheduled_delivery_date' then (p_changes ->> 'scheduled_delivery_date')::date else o.scheduled_delivery_date end,
    production_date = case when p_changes ? 'production_date' then (p_changes ->> 'production_date')::date else o.production_date end,
    language = coalesce(p_changes ->> 'language', o.language),
    delivery_fee = v_fee,
    total = o.subtotal + coalesce(v_fee, 0)
  where o.id = v.id
  returning * into v;
  if v.phone is null and v.email is null then raise exception 'INVALID_INPUT:email'; end if;
  return v;
end;
$$;

-- Items: the whole list, [{ "size_id": "...", "quantity": 2 }, ...]. Lines that
-- stay keep the price the customer was given; new lines get today's price.
-- Stock follows: given back for what was taken, taken for what's now ordered.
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

  -- the old prices, by size
  select coalesce(jsonb_object_agg(size_id::text, unit_price), '{}') into v_old
  from (select distinct on (size_id) size_id, unit_price from public.order_items where order_id = v.id and size_id is not null) x;

  perform set_config('shweetbrew.stock_order_id', v.id::text, true);
  perform set_config('shweetbrew.stock_note', 'Order ' || v.reference || ' changed', true);

  -- give back what the old lines took
  perform set_config('shweetbrew.stock_reason', 'order_cancelled', true);
  for v_line in
    select size_id, sum(stock_taken)::int as qty from public.order_items
    where order_id = v.id and size_id is not null and stock_taken > 0 group by size_id order by size_id
  loop
    update public.product_sizes set stock = stock + v_line.qty where id = v_line.size_id and stock is not null;
  end loop;
  delete from public.order_items where order_id = v.id;

  -- the new lines, merged by size, sizes locked in a fixed order
  perform set_config('shweetbrew.items_manual', '1', true);
  perform set_config('shweetbrew.stock_reason', 'order', true);
  for v_line in
    select ps.id as size_id, ps.stock, ps.price, ps.label, p.id as product_id, p.name_en, c.name_en as cat, x.qty
    from (
      select (i ->> 'size_id')::uuid as size_id, sum((i ->> 'quantity')::int)::int as qty
      from jsonb_array_elements(p_items) i group by 1
    ) x
    join public.product_sizes ps on ps.id = x.size_id
    join public.products p on p.id = ps.product_id
    join public.categories c on c.id = p.category_id
    order by ps.id
    for update of ps
  loop
    if v_line.qty is null or v_line.qty < 1 or v_line.qty > 200 then raise exception 'INVALID_INPUT:items'; end if;
    if v_line.stock is not null and v_line.stock < v_line.qty then
      raise exception 'OUT_OF_STOCK:%:%:%', v_line.product_id, v_line.label, v_line.stock;
    end if;
    insert into public.order_items (order_id, product_id, size_id, product_name, category_name, size_label, unit_price, quantity, stock_taken)
    values (v.id, v_line.product_id, v_line.size_id, v_line.name_en, v_line.cat, v_line.label,
            coalesce((v_old ->> v_line.size_id::text)::numeric, v_line.price), v_line.qty,
            case when v_line.stock is not null then v_line.qty else 0 end);
    update public.product_sizes set stock = stock - v_line.qty where id = v_line.size_id and stock is not null;
  end loop;
  if (select count(*) from public.order_items where order_id = v.id) <> (select count(distinct i ->> 'size_id') from jsonb_array_elements(p_items) i) then
    raise exception 'INVALID_INPUT:items'; -- a size that doesn't exist
  end if;
  perform set_config('shweetbrew.items_manual', '', true);
  perform set_config('shweetbrew.stock_reason', '', true);
  perform set_config('shweetbrew.stock_order_id', '', true);
  perform set_config('shweetbrew.stock_note', '', true);

  select sum(line_total) into v_sub from public.order_items where order_id = v.id;
  update public.orders set subtotal = v_sub, total = v_sub + coalesce(delivery_fee, 0)
  where id = v.id returning * into v;
  return v;
end;
$$;

-- Log an order taken on WhatsApp or the phone. p_request_id is made by the app,
-- so sending it twice (bad signal) still makes one order.
create or replace function public.admin_add_order(p_order jsonb, p_request_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_result jsonb;
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN' using errcode = '42501'; end if;
  if p_request_id is null then raise exception 'INVALID_INPUT:request_id'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_request_id::text, 0));
  select id into v_id from public.orders where request_id = p_request_id;
  if v_id is not null then
    return (select jsonb_build_object('id', id, 'reference', reference, 'total', total, 'repeat', true) from public.orders where id = v_id);
  end if;
  if coalesce(p_order ->> 'source', '') not in ('whatsapp', 'phone', 'admin') then
    p_order := p_order || '{"source":"admin"}';
  end if;
  v_result := public.place_order_core(p_order);
  update public.orders set request_id = p_request_id where id = (v_result ->> 'id')::uuid;
  return v_result;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Stock
-- ---------------------------------------------------------------------------
-- As in 0006, but a size that isn't counted stays uncounted: start counting with
-- admin_set_stock (a number), stop with admin_set_stock(size, null).
create or replace function public.admin_adjust_stock(
  p_size_id uuid,
  p_change  integer,
  p_reason  public.stock_reason default 'adjustment',
  p_note    text default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_stock integer;
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN' using errcode = '42501'; end if;
  if p_reason in ('order', 'order_cancelled', 'order_restored') then raise exception 'INVALID_INPUT:reason'; end if;
  if p_change is null or p_change = 0 then raise exception 'INVALID_INPUT:change'; end if;
  select stock into v_stock from public.product_sizes where id = p_size_id for update;
  if not found then raise exception 'INVALID_INPUT:size_id'; end if;
  if v_stock is null then raise exception 'NOT_COUNTED'; end if;
  if v_stock + p_change < 0 then raise exception 'OUT_OF_STOCK:%', v_stock; end if;

  perform set_config('shweetbrew.stock_reason', p_reason::text, true);
  perform set_config('shweetbrew.stock_note', coalesce(p_note, ''), true);
  update public.product_sizes set stock = stock + p_change where id = p_size_id returning stock into v_stock;
  perform set_config('shweetbrew.stock_reason', '', true);
  perform set_config('shweetbrew.stock_note', '', true);
  return v_stock;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Who changed what
-- ---------------------------------------------------------------------------
create table if not exists public.audit_log (
  id          bigint generated always as identity primary key,
  at          timestamptz not null default now(),
  who         uuid default auth.uid(),
  table_name  text not null,
  row_id      text not null,
  action      text not null,          -- INSERT / UPDATE / DELETE
  changes     jsonb not null default '{}'  -- { column: [old, new] }; personal details: { column: "changed" }
);
create index if not exists audit_log_row_idx on public.audit_log (table_name, row_id, at desc);
create index if not exists audit_log_at_idx on public.audit_log (at desc);

create or replace function public.audit_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_changes jsonb := '{}';
  k text;
  personal constant text[] := array['customer_name', 'phone', 'email', 'city', 'street', 'apartment', 'notes', 'full_name'];
  skip constant text[] := array['updated_at', 'version', 'created_at'];
begin
  if tg_op = 'UPDATE' then
    for k in select jsonb_object_keys(v_new) loop
      if k = any (skip) or v_new -> k is not distinct from v_old -> k then continue; end if;
      v_changes := v_changes || jsonb_build_object(k, case when k = any (personal) then to_jsonb('changed'::text) else jsonb_build_array(v_old -> k, v_new -> k) end);
    end loop;
    if v_changes = '{}' then return null; end if;
  end if;
  insert into public.audit_log (table_name, row_id, action, changes)
  values (tg_table_name, coalesce(v_new, v_old) ->> 'id', tg_op, v_changes);
  return null;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['orders', 'order_items', 'products', 'product_sizes', 'categories', 'delivery_zones', 'profiles'] loop
    execute format('drop trigger if exists audit on public.%I', t);
    execute format('create trigger audit after insert or update or delete on public.%I for each row execute function public.audit_change()', t);
  end loop;
end $$;

alter table public.audit_log enable row level security;
drop policy if exists "Admins read the change log" on public.audit_log;
create policy "Admins read the change log" on public.audit_log for select to authenticated using ((select public.is_admin()));
revoke all on public.audit_log from anon, authenticated;
grant select on public.audit_log to authenticated;
grant all on public.audit_log to service_role;

-- ---------------------------------------------------------------------------
-- 2 + 5. What the API may still change directly
-- ---------------------------------------------------------------------------
-- Orders and their lines: only through the functions above
drop policy if exists "Admins delete orders" on public.orders;
revoke insert, update, delete on public.orders from authenticated;
revoke insert, update, delete on public.order_items from authenticated;
-- The catalogue and areas: admins edit them (row security from 0003/0004), but never delete
revoke delete on public.products, public.product_sizes, public.categories, public.delivery_zones from authenticated;

-- The order list, rebuilt so it has the new columns
drop view if exists public.order_overview;
create view public.order_overview with (security_invoker = true) as
select
  o.*,
  (select coalesce(sum(oi.quantity), 0) from public.order_items oi where oi.order_id = o.id)::int as item_count,
  (o.status = 'cancelled' and o.payment_status = 'paid') as refund_due,
  coalesce(o.scheduled_delivery_date, o.requested_delivery_date) as delivery_date
from public.orders o;
revoke all on public.order_overview from anon;
grant select on public.order_overview to authenticated, service_role;

-- Functions: internal ones closed, the rest for signed-in users (each checks is_admin itself)
revoke all on function public.production_wednesday(timestamptz) from public;
revoke all on function public.order_before_insert() from public, anon, authenticated;
revoke all on function public.order_before_update() from public, anon, authenticated;
revoke all on function public.order_item_before_insert() from public, anon, authenticated;
revoke all on function public.audit_change() from public, anon, authenticated;
revoke all on function public.admin_lock_order(uuid, integer) from public, anon, authenticated;
grant execute on function public.production_wednesday(timestamptz) to authenticated, service_role;
do $$
declare f text;
begin
  foreach f in array array[
    'public.admin_set_status(uuid, public.order_status, integer, boolean)',
    'public.admin_set_payment(uuid, public.payment_status, integer, text)',
    'public.admin_update_order(uuid, jsonb, integer)',
    'public.admin_set_items(uuid, jsonb, integer)',
    'public.admin_add_order(jsonb, uuid)',
    'public.admin_adjust_stock(uuid, integer, public.stock_reason, text)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;
