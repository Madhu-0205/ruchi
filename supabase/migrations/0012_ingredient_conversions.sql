-- ═════════════════════════════════════════════════════════════
-- RUCHI — ingredient conversions for household stock (migration 0012)
-- ═════════════════════════════════════════════════════════════
-- Additive only. Migration 0011 converts a purchase or deduction only
-- when both units are in the same dimension (g ↔ kg, ml ↔ tbsp). A
-- purchase in a different dimension (pieces into a g pantry, or spoons
-- into a g pantry) kept the old balance because the server had no
-- ingredient evidence.
--
-- This migration adds that evidence:
--
--   • public.ingredient_conversions holds, per ingredient, the catalog's
--     grams per ml (density), grams per piece (count) and grams per
--     packet. It is readable by authenticated users and written only by
--     migrations. Every value matches src/lib/data/ingredients.ts.
--   • public.ruchi_convert_ingredient_quantity converts across
--     dimensions through grams when the needed evidence exists. When it
--     does not exist it returns NULL, so an honest conversion is never
--     invented.
--   • apply_household_purchase and apply_household_consumption now use
--     that function for their stock change. Purchases of a countable or
--     spoon-measured ingredient now add to a pantry stored in grams.

-- ── evidence table ──────────────────────────────────────────
create table if not exists public.ingredient_conversions (
  ingredient_id text primary key,
  grams_per_ml numeric check (grams_per_ml is null or grams_per_ml > 0),
  grams_per_piece numeric check (grams_per_piece is null or grams_per_piece > 0),
  grams_per_packet numeric check (grams_per_packet is null or grams_per_packet > 0)
);

comment on table public.ingredient_conversions is
  'Household conversion evidence per ingredient (density, piece mass, packet mass). Mirrors src/lib/data/ingredients.ts.';

alter table public.ingredient_conversions enable row level security;

drop policy if exists "ingredient conversions are readable" on public.ingredient_conversions;
create policy "ingredient conversions are readable"
  on public.ingredient_conversions
  for select
  to authenticated
  using (true);

revoke all on table public.ingredient_conversions from public;
grant select on table public.ingredient_conversions to authenticated;

-- ── seed (matches the 2026-12-15 catalog) ───────────────────
insert into public.ingredient_conversions
  (ingredient_id, grams_per_ml, grams_per_piece, grams_per_packet)
values
  ('baking-soda', 0.92, null, null),
  ('banana', null, 120, null),
  ('black-pepper', 0.46, null, null),
  ('bread', null, 28, null),
  ('brinjal', null, 250, null),
  ('butter', 0.95, null, null),
  ('capsicum', null, 150, null),
  ('carrot', null, 80, null),
  ('chaat-masala', 0.27, null, null),
  ('chaat-papdi', null, 4, null),
  ('cheese', null, 28, null),
  ('chili-powder', 0.4, null, null),
  ('coconut-milk', 0.94, null, null),
  ('coconut-oil', 0.91, null, null),
  ('coriander-powder', 0.27, null, null),
  ('corn-flour', 0.53, null, null),
  ('cream', 0.99, null, null),
  ('cucumber', null, 300, null),
  ('cumin', 0.42, null, null),
  ('curry-leaves', null, 0.2, null),
  ('drumstick', null, 120, null),
  ('egg', null, 50, null),
  ('garam-masala', 0.4, null, null),
  ('garlic', null, 3, null),
  ('ghee', 0.9, null, null),
  ('ginger', 0.4, null, null),
  ('ginger-garlic', 0.8, null, null),
  ('green-chili', null, 5, null),
  ('green-chutney', 1, null, null),
  ('kasuri-methi', 0.2, null, null),
  ('lemon', null, 50, null),
  ('maida', 0.52, null, null),
  ('milk', 1.02, null, null),
  ('mustard-oil', 0.93, null, null),
  ('mustard-seeds', 0.6, null, null),
  ('noodles', null, null, 70),
  ('oil', 0.91, null, null),
  ('okra', null, 12, null),
  ('onion', null, 120, null),
  ('pani-puri-shells', null, 4.9, null),
  ('peanut', 0.61, null, null),
  ('poppy-seeds', 0.56, null, null),
  ('potato', null, 130, null),
  ('rice-flour', 0.66, null, null),
  ('salt', 1.2, null, null),
  ('sambar-powder', 0.5, null, null),
  ('soy-sauce', 1.07, null, null),
  ('spring-onion', null, 15, null),
  ('sugar', 0.84, null, null),
  ('tamarind', 1.2, null, null),
  ('tamarind-chutney', 1.1, null, null),
  ('tea', 0.4, null, null),
  ('tomato', null, 100, null),
  ('turmeric', 0.6, null, null),
  ('urad-dal', 0.8, null, null),
  ('vinegar', 0.99, null, null),
  ('water', 1, null, null)
on conflict (ingredient_id) do update
  set grams_per_ml = excluded.grams_per_ml,
      grams_per_piece = excluded.grams_per_piece,
      grams_per_packet = excluded.grams_per_packet;

-- ── cross-dimension conversion with ingredient evidence ─────
-- Same-dimension conversions use the plain factor table (0011). A
-- cross-dimension conversion goes through grams and needs the evidence
-- row; NULL means "no honest conversion exists".
create or replace function public.ruchi_convert_ingredient_quantity(
  p_ingredient_id text,
  q numeric,
  from_unit text,
  to_unit text
)
returns numeric
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  from_dim text := public.ruchi_unit_dimension(from_unit);
  to_dim text := public.ruchi_unit_dimension(to_unit);
  same numeric;
  conv public.ingredient_conversions%rowtype;
  grams numeric;
begin
  if q is null then return null; end if;
  if from_unit = to_unit then return q; end if;
  if from_dim is null or to_dim is null then return null; end if;

  same := public.ruchi_convert_quantity(q, from_unit, to_unit);
  if same is not null then return same; end if;

  select * into conv
    from public.ingredient_conversions
    where ingredient_id = p_ingredient_id;
  if not found then return null; end if;

  -- Input to grams.
  if from_dim = 'mass' then
    grams := q * public.ruchi_unit_factor(from_unit);
  elsif from_dim = 'volume' and conv.grams_per_ml is not null then
    grams := q * public.ruchi_unit_factor(from_unit) * conv.grams_per_ml;
  elsif from_dim = 'count' and conv.grams_per_piece is not null then
    grams := q * public.ruchi_unit_factor(from_unit) * conv.grams_per_piece;
  elsif from_dim = 'packet' and conv.grams_per_packet is not null then
    grams := q * conv.grams_per_packet;
  else
    return null;
  end if;

  -- Grams to the target unit.
  if to_dim = 'mass' then
    return grams / public.ruchi_unit_factor(to_unit);
  elsif to_dim = 'volume' and conv.grams_per_ml is not null then
    return grams / conv.grams_per_ml / public.ruchi_unit_factor(to_unit);
  elsif to_dim = 'count' and conv.grams_per_piece is not null then
    return grams / conv.grams_per_piece / public.ruchi_unit_factor(to_unit);
  elsif to_dim = 'packet' and conv.grams_per_packet is not null then
    return grams / conv.grams_per_packet / public.ruchi_unit_factor(to_unit);
  else
    return null;
  end if;
end;
$$;

revoke all on function public.ruchi_convert_ingredient_quantity(text, numeric, text, text) from public;
grant execute on function public.ruchi_convert_ingredient_quantity(text, numeric, text, text) to authenticated;

-- ── purchase: same contract as 0011, evidence-aware stock line ──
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
                public.ruchi_convert_ingredient_quantity(
                  item->>'ingredientId',
                  excluded.quantity, excluded.unit, public.pantry_items.unit),
                excluded.quantity)
            -- Convertible (same dimension, or cross-dimension with
            -- catalog evidence): ADD the signed change to the balance.
            when public.ruchi_convert_ingredient_quantity(
                   item->>'ingredientId',
                   excluded.quantity, excluded.unit, public.pantry_items.unit) is not null then
              public.pantry_items.quantity + public.ruchi_convert_ingredient_quantity(
                item->>'ingredientId',
                excluded.quantity, excluded.unit, public.pantry_items.unit)
            -- No honest conversion exists: keep the stored balance.
            else public.pantry_items.quantity
          end,
          name = excluded.name,
          updated_at = greatest(public.pantry_items.updated_at, excluded.updated_at),
          deleted_at = null;
  end loop;

  return 'applied';
end;
$$;

-- ── confirmed cooking deduction: same contract as 0011 ──────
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

    want := public.ruchi_convert_ingredient_quantity(
      item->>'ingredientId',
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

grant execute on function public.apply_household_purchase(text, integer, jsonb, text, timestamptz) to authenticated;
grant execute on function public.apply_household_consumption(text, jsonb, text, timestamptz) to authenticated;
revoke all on function public.apply_household_purchase(text, integer, jsonb, text, timestamptz) from public;
revoke all on function public.apply_household_consumption(text, jsonb, text, timestamptz) from public;
