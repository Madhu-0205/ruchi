-- ═════════════════════════════════════════════════════════════
-- RUCHI — concurrent household stock (migration 0011)
-- ═════════════════════════════════════════════════════════════
-- Additive only. Fixes one rule: two devices that were offline at the
-- same time must ADD their stock changes to the server balance, not
-- replace it.
--
--   • a purchase applies its SIGNED stock change inside the same
--     transaction that writes the purchase row and its expense;
--   • a confirmed cooking deduction applies its signed change inside
--     its own transaction, keyed once per (cook, ingredient);
--   • both convert the incoming unit into the stored unit with a plain
--     factor table (mass / volume / count / packet). When the two units
--     are not in the same dimension the function keeps the stored
--     balance instead of inventing a conversion;
--   • a "set stock to a measured quantity" write (apply_pantry_item)
--     stays a separate, absolute write guarded by its timestamp, so it
--     can never be replayed as a purchase and a delayed one can never
--     overwrite a newer purchase.
--
-- The updated_at trigger used to overwrite every explicit timestamp with
-- now(). That made a client edit a few milliseconds after the previous
-- one look OLDER than the stored server time, so the guard rejected real
-- edits. The trigger now only touches a row whose write left updated_at
-- unchanged.

-- ── trigger: honour an explicit timestamp ────────────────────
create or replace function public.ruchi_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  -- A sync function passes the client timestamp on purpose; only a write
  -- that leaves updated_at alone is a plain "touch".
  if new.updated_at is null or new.updated_at is not distinct from old.updated_at then
    new.updated_at = now();
  end if;
  return new;
end;
$$;

-- ── unit factors (no ingredient evidence needed) ─────────────
create or replace function public.ruchi_unit_dimension(unit text)
returns text
language sql
immutable
as $$
  select case
    when unit in ('g', 'kg') then 'mass'
    when unit in ('ml', 'l', 'cup', 'tbsp', 'tsp') then 'volume'
    when unit in ('piece', 'dozen') then 'count'
    when unit = 'packet' then 'packet'
    else null
  end;
$$;

create or replace function public.ruchi_unit_factor(unit text)
returns numeric
language sql
immutable
as $$
  select case unit
    when 'g' then 1::numeric
    when 'kg' then 1000::numeric
    when 'ml' then 1::numeric
    when 'l' then 1000::numeric
    when 'cup' then 240::numeric
    when 'tbsp' then 15::numeric
    when 'tsp' then 5::numeric
    when 'piece' then 1::numeric
    when 'dozen' then 12::numeric
    when 'packet' then 1::numeric
    else null
  end;
$$;

-- Convert q from one unit to another inside the same dimension.
-- NULL means "no honest conversion exists" (g → ml, g → piece, unknown unit).
create or replace function public.ruchi_convert_quantity(q numeric, from_unit text, to_unit text)
returns numeric
language sql
immutable
as $$
  select case
    when q is null then null
    when from_unit = to_unit then q
    when public.ruchi_unit_dimension(from_unit) is null then null
    when public.ruchi_unit_dimension(to_unit) is null then null
    when public.ruchi_unit_dimension(from_unit) <> public.ruchi_unit_dimension(to_unit) then null
    else q * public.ruchi_unit_factor(from_unit) / public.ruchi_unit_factor(to_unit)
  end;
$$;

grant execute on function public.ruchi_unit_dimension(text) to authenticated;
grant execute on function public.ruchi_unit_factor(text) to authenticated;
grant execute on function public.ruchi_convert_quantity(numeric, text, text) to authenticated;
revoke all on function public.ruchi_unit_dimension(text) from public;
revoke all on function public.ruchi_unit_factor(text) from public;
revoke all on function public.ruchi_convert_quantity(numeric, text, text) from public;

-- ── purchase: purchase row + expense + SIGNED stock change ──
-- Same signature as 0010, so a client that still sends the old shape
-- keeps working. The stock line now adds a converted delta and never
-- replaces a balance it cannot convert.
create or replace function public.apply_household_purchase(
  p_idempotency_key text,
  p_total_paise integer,
  p_items jsonb,
  p_note text default null,
  p_at timestamptz default now()
)
returns text
language plpgsql
security invoker
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  item jsonb;
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;
  if p_idempotency_key is null or length(p_idempotency_key) = 0 then
    raise exception 'idempotency key required';
  end if;
  if p_total_paise is null or p_total_paise < 0 then
    raise exception 'total must be a non-negative integer';
  end if;
  if jsonb_typeof(p_items) <> 'array' then
    raise exception 'items must be a JSON array';
  end if;

  -- The unique key is the authority: a retry sees its own row and stops.
  if exists (
    select 1 from public.grocery_purchases
    where user_id = uid and idempotency_key = p_idempotency_key
  ) then
    return 'duplicate';
  end if;

  insert into public.grocery_purchases
    (user_id, total_paise, item_count, idempotency_key, note, at)
  values
    (uid, p_total_paise, jsonb_array_length(p_items), p_idempotency_key, p_note, p_at);

  insert into public.expense_records
    (user_id, amount_paise, category, note, idempotency_key, at)
  values
    (uid, p_total_paise, 'groceries', coalesce(p_note, 'Grocery purchase'),
     p_idempotency_key, p_at)
  on conflict (user_id, idempotency_key) where idempotency_key is not null
  do nothing;

  for item in select * from jsonb_array_elements(p_items)
  loop
    insert into public.inventory_transactions
      (user_id, ingredient_id, kind, delta, idempotency_key, note, at)
    values
      (uid,
       item->>'ingredientId',
       'purchase',
       (item->>'quantity')::numeric,
       p_idempotency_key || ':' || (item->>'ingredientId'),
       p_note,
       p_at);

    insert into public.pantry_items
      (user_id, ingredient_id, name, quantity, unit, category, storage, updated_at)
    values
      (uid,
       item->>'ingredientId',
       coalesce(item->>'name', item->>'ingredientId'),
       (item->>'quantity')::numeric,
       coalesce(item->>'unit', 'g'),
       coalesce(item->>'category', 'packaged'),
       coalesce(item->>'storage', 'pantry'),
       p_at)
    on conflict (user_id, ingredient_id) do update
      set quantity = case
            -- Unknown balance: the purchase is the first known quantity.
            when public.pantry_items.quantity is null then
              coalesce(
                public.ruchi_convert_quantity(
                  excluded.quantity, excluded.unit, public.pantry_items.unit),
                excluded.quantity)
            -- Same dimension: ADD the signed change to the current balance.
            when public.ruchi_convert_quantity(
                   excluded.quantity, excluded.unit, public.pantry_items.unit) is not null then
              public.pantry_items.quantity + public.ruchi_convert_quantity(
                excluded.quantity, excluded.unit, public.pantry_items.unit)
            -- Different dimensions (g vs piece): keep the stored balance
            -- rather than replace it with a number we cannot compare.
            else public.pantry_items.quantity
          end,
          name = excluded.name,
          updated_at = greatest(public.pantry_items.updated_at, excluded.updated_at),
          deleted_at = null;
  end loop;

  return 'applied';
end;
$$;

-- ── confirmed cooking deduction: exactly once per (cook, ingredient) ──
create or replace function public.apply_household_consumption(
  p_idempotency_key text,
  p_items jsonb,
  p_note text default null,
  p_at timestamptz default now()
)
returns text
language plpgsql
security invoker
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  item jsonb;
  inserted integer := 0;
  moved integer := 0;
  want numeric;
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;
  if p_idempotency_key is null or length(p_idempotency_key) = 0 then
    raise exception 'idempotency key required';
  end if;
  if jsonb_typeof(p_items) <> 'array' then
    raise exception 'items must be a JSON array';
  end if;

  for item in select * from jsonb_array_elements(p_items)
  loop
    -- One ledger row per ingredient is the idempotency gate: a replay
    -- inserts nothing and therefore deducts nothing.
    insert into public.inventory_transactions
      (user_id, ingredient_id, kind, delta, idempotency_key, note, at)
    values
      (uid,
       item->>'ingredientId',
       'consume',
       -1 * coalesce((item->>'quantity')::numeric, 0),
       p_idempotency_key || ':' || (item->>'ingredientId'),
       p_note,
       p_at)
    on conflict (user_id, idempotency_key) where idempotency_key is not null
    do nothing;

    get diagnostics moved = row_count;
    if moved = 0 then
      continue;
    end if;
    inserted := inserted + 1;

    want := public.ruchi_convert_quantity(
      (item->>'quantity')::numeric,
      coalesce(item->>'unit', 'g'),
      (select unit from public.pantry_items
        where user_id = uid and ingredient_id = item->>'ingredientId'));

    update public.pantry_items
      set quantity = greatest(0, quantity - want),
          updated_at = greatest(updated_at, p_at)
    where user_id = uid
      and ingredient_id = item->>'ingredientId'
      and quantity is not null
      and want is not null;
  end loop;

  if inserted = 0 then
    return 'duplicate';
  end if;
  return 'applied';
end;
$$;

-- apply_pantry_item (0010) stays the explicit "set stock to a measured
-- quantity" write: absolute value, guarded by the client timestamp, and
-- rejected when the server already holds a newer edit or purchase.
comment on function public.apply_pantry_item(text, text, numeric, text, text, text, integer, numeric, date, timestamptz, timestamptz) is
  'Set the pantry line to a measured absolute quantity. Never a purchase or a consumption delta.';

grant execute on function public.apply_household_purchase(text, integer, jsonb, text, timestamptz) to authenticated;
grant execute on function public.apply_household_consumption(text, jsonb, text, timestamptz) to authenticated;
revoke all on function public.apply_household_purchase(text, integer, jsonb, text, timestamptz) from public;
revoke all on function public.apply_household_consumption(text, jsonb, text, timestamptz) from public;
