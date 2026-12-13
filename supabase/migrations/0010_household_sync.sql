-- ═════════════════════════════════════════════════════════════
-- RUCHI — household sync (migration 0010)
-- ═════════════════════════════════════════════════════════════
-- Additive only: no existing row is altered or deleted.
--
-- Adds the columns and functions the client sync layer needs to apply an
-- offline change exactly once:
--
--   • a purchase, its expense and its stock increase happen in ONE
--     transaction, guarded by the purchase idempotency key;
--   • pantry writes carry the client's `updated_at`, so an older write
--     cannot resurrect a newer edit or a deletion;
--   • the meal plan is replaced as one snapshot, so deletions propagate;
--   • grocery-list saves are upserts with a tombstone for deletes.
--
-- Every function is SECURITY INVOKER: RLS still decides what the caller
-- may read or write. A signed-out caller has no grants at all.

-- ── columns ─────────────────────────────────────────────────

alter table public.pantry_items
  add column if not exists deleted_at timestamptz;

alter table public.meal_plan_entries
  add column if not exists client_id text;
alter table public.meal_plan_entries
  add column if not exists updated_at timestamptz not null default now();

alter table public.grocery_lists
  add column if not exists client_id text;
alter table public.grocery_lists
  add column if not exists deleted boolean not null default false;

create unique index if not exists grocery_lists_client_id
  on public.grocery_lists (user_id, client_id)
  where client_id is not null;

create index if not exists pantry_items_updated
  on public.pantry_items (user_id, updated_at);

-- ── purchase: purchase row + expense + stock, exactly once ───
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
            when public.pantry_items.quantity is null then excluded.quantity
            when public.pantry_items.unit = excluded.unit
              then public.pantry_items.quantity + excluded.quantity
            -- Differing units: the server has no evidence table, so it
            -- keeps the incoming purchase amount instead of guessing a
            -- conversion. The client recomputes from its own evidence on
            -- the next pull.
            else excluded.quantity
          end,
          name = excluded.name,
          updated_at = greatest(public.pantry_items.updated_at, excluded.updated_at),
          deleted_at = null;
  end loop;

  return 'applied';
end;
$$;

-- ── pantry: last-writer-wins with a timestamp guard ─────────
create or replace function public.apply_pantry_item(
  p_ingredient_id text,
  p_name text,
  p_quantity numeric,
  p_unit text,
  p_category text,
  p_storage text,
  p_price_paise integer,
  p_min_stock numeric,
  p_expiry_date date,
  p_updated_at timestamptz,
  p_deleted_at timestamptz default null
)
returns boolean
language plpgsql
security invoker
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  changed boolean := false;
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;

  insert into public.pantry_items
    (user_id, ingredient_id, name, quantity, unit, category, storage,
     price_paise, min_stock, expiry_date, updated_at, deleted_at)
  values
    (uid, p_ingredient_id, p_name, p_quantity, p_unit, p_category, p_storage,
     p_price_paise, p_min_stock, p_expiry_date, p_updated_at, p_deleted_at)
  on conflict (user_id, ingredient_id) do update
    set name = excluded.name,
        quantity = excluded.quantity,
        unit = excluded.unit,
        category = excluded.category,
        storage = excluded.storage,
        price_paise = excluded.price_paise,
        min_stock = excluded.min_stock,
        expiry_date = excluded.expiry_date,
        updated_at = excluded.updated_at,
        deleted_at = excluded.deleted_at
    where public.pantry_items.updated_at <= excluded.updated_at;

  get diagnostics changed = row_count;
  return changed;
end;
$$;

-- ── meal plan: one snapshot replaces the whole plan ─────────
create or replace function public.replace_household_meal_plans(
  p_entries jsonb,
  p_dates date[] default null
)
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  entry jsonb;
  kept_dates date[] := coalesce(p_dates, '{}');
  touched integer := 0;
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;
  if jsonb_typeof(p_entries) <> 'array' then
    raise exception 'entries must be a JSON array';
  end if;

  for entry in select * from jsonb_array_elements(p_entries)
  loop
    insert into public.meal_plan_entries
      (user_id, plan_date, slot, kind, recipe_id, label, servings, guests,
       locked, client_id, updated_at)
    values
      (uid,
       (entry->>'date')::date,
       entry->>'slot',
       coalesce(entry->>'kind', 'recipe'),
       entry->>'recipeId',
       entry->>'label',
       coalesce((entry->>'servings')::integer, 1),
       coalesce((entry->>'guests')::integer, 0),
       coalesce((entry->>'locked')::boolean, false),
       entry->>'id',
       to_timestamp((entry->>'createdAt')::double precision / 1000))
    on conflict (user_id, plan_date, slot) do update
      set kind = excluded.kind,
          recipe_id = excluded.recipe_id,
          label = excluded.label,
          servings = excluded.servings,
          guests = excluded.guests,
          locked = excluded.locked,
          client_id = excluded.client_id,
          updated_at = now();
    touched := touched + 1;
  end loop;

  -- Anything the snapshot does not contain is deliberately removed. Only
  -- rows the caller names as covered are swept, so a plan synced from a
  -- short window never deletes another window's meals. If the caller sends
  -- no dates, the entries' own dates are the covered set.
  if array_length(kept_dates, 1) is null then
    select coalesce(array_agg(distinct (e->>'date')::date), '{}')
      into kept_dates
      from jsonb_array_elements(p_entries) e;
  end if;
  if array_length(kept_dates, 1) is not null then
    delete from public.meal_plan_entries
    where user_id = uid
      and plan_date = any(kept_dates)
      and (plan_date, slot) not in (
        select (e->>'date')::date, e->>'slot'
        from jsonb_array_elements(p_entries) e
      );
  end if;

  return touched;
end;
$$;

-- ── standalone expense (eating out, other): exactly once ────
create or replace function public.apply_household_expense(
  p_amount_paise integer,
  p_category text,
  p_note text,
  p_idempotency_key text,
  p_at timestamptz default now()
)
returns text
language plpgsql
security invoker
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;
  if p_amount_paise is null or p_amount_paise <= 0 then
    raise exception 'amount must be positive';
  end if;
  if p_idempotency_key is null or length(p_idempotency_key) = 0 then
    raise exception 'idempotency key required';
  end if;

  insert into public.expense_records
    (user_id, amount_paise, category, note, idempotency_key, at)
  values
    (uid, p_amount_paise, coalesce(p_category, 'other'), p_note,
     p_idempotency_key, p_at)
  on conflict (user_id, idempotency_key) where idempotency_key is not null
  do nothing;

  return 'applied';
end;
$$;

-- ── grocery list: upsert with a tombstone ───────────────────
create or replace function public.apply_household_grocery_list(
  p_client_id text,
  p_name text,
  p_mode text,
  p_total_paise integer,
  p_people integer,
  p_days integer,
  p_items jsonb,
  p_updated_at timestamptz,
  p_deleted boolean default false
)
returns boolean
language plpgsql
security invoker
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  changed boolean := false;
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;
  if p_client_id is null or length(p_client_id) = 0 then
    raise exception 'client id required';
  end if;

  insert into public.grocery_lists
    (user_id, client_id, name, mode, total_paise, people, days, items,
     updated_at, deleted)
  values
    (uid, p_client_id, p_name, p_mode, p_total_paise, p_people, p_days,
     coalesce(p_items, '[]'::jsonb), p_updated_at, p_deleted)
  on conflict (user_id, client_id) where client_id is not null do update
    set name = excluded.name,
        mode = excluded.mode,
        total_paise = excluded.total_paise,
        people = excluded.people,
        days = excluded.days,
        items = excluded.items,
        updated_at = excluded.updated_at,
        deleted = excluded.deleted
    where public.grocery_lists.updated_at <= excluded.updated_at;

  get diagnostics changed = row_count;
  return changed;
end;
$$;

grant execute on function public.apply_household_purchase(text, integer, jsonb, text, timestamptz) to authenticated;
grant execute on function public.apply_pantry_item(text, text, numeric, text, text, text, integer, numeric, date, timestamptz, timestamptz) to authenticated;
grant execute on function public.replace_household_meal_plans(jsonb, date[]) to authenticated;
grant execute on function public.apply_household_grocery_list(text, text, text, integer, integer, integer, jsonb, timestamptz, boolean) to authenticated;
grant execute on function public.apply_household_expense(integer, text, text, text, timestamptz) to authenticated;

revoke all on function public.apply_household_purchase(text, integer, jsonb, text, timestamptz) from public;
revoke all on function public.apply_pantry_item(text, text, numeric, text, text, text, integer, numeric, date, timestamptz, timestamptz) from public;
revoke all on function public.replace_household_meal_plans(jsonb, date[]) from public;
revoke all on function public.apply_household_grocery_list(text, text, text, integer, integer, integer, jsonb, timestamptz, boolean) from public;
revoke all on function public.apply_household_expense(integer, text, text, text, timestamptz) from public;
