-- ═════════════════════════════════════════════════════════════
-- RUCHI — household layer (migration 0009)
-- ═════════════════════════════════════════════════════════════
-- Durable, per-user records for the pantry, prices, meal plans,
-- grocery lists and purchases, budgets, expenses, cooking sessions and
-- household preferences.
--
-- Rules:
--   • every row is owned by auth.uid(); RLS is enabled on every table
--   • anonymous sessions have no grants at all
--   • writes that must not repeat carry a UNIQUE idempotency key:
--       purchases      (user_id, idempotency_key)
--       expenses       (user_id, idempotency_key)
--       pantry events  (user_id, idempotency_key) when present
--   • quantities are NUMERIC and NULLABLE: NULL means "present, quantity
--     unknown", the same contract as the client model. A missing quantity
--     is never coerced to zero.
--   • money is integer paise. No floating-point rupees are stored.
--   • the migration is idempotent: re-running it changes nothing.
--
-- This migration only ADDS tables. It never alters or deletes existing
-- data from 0001–0008.

-- ── shared updated_at trigger ───────────────────────────────
create or replace function public.ruchi_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ── pantry ──────────────────────────────────────────────────
create table if not exists public.pantry_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  ingredient_id text not null,
  name text not null,
  quantity numeric,
  unit text not null default 'g',
  category text not null default 'packaged',
  storage text not null default 'pantry',
  purchase_date date,
  expiry_date date,
  price_paise integer check (price_paise is null or price_paise >= 0),
  min_stock numeric check (min_stock is null or min_stock >= 0),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, ingredient_id)
);

comment on column public.pantry_items.quantity is
  'NULL = the ingredient is present but its quantity is unknown. Never coerce to 0.';

drop trigger if exists pantry_items_touch on public.pantry_items;
create trigger pantry_items_touch
  before update on public.pantry_items
  for each row execute function public.ruchi_touch_updated_at();

create table if not exists public.inventory_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  pantry_item_id uuid references public.pantry_items (id) on delete set null,
  ingredient_id text not null,
  kind text not null check (kind in ('add', 'consume', 'purchase', 'adjust')),
  delta numeric,
  idempotency_key text,
  note text,
  at timestamptz not null default now()
);

create unique index if not exists inventory_transactions_idempotency
  on public.inventory_transactions (user_id, idempotency_key)
  where idempotency_key is not null;
create index if not exists inventory_transactions_user_at
  on public.inventory_transactions (user_id, at desc);

-- ── prices ──────────────────────────────────────────────────
create table if not exists public.ingredient_prices (
  user_id uuid not null references auth.users (id) on delete cascade,
  ingredient_id text not null,
  paise integer not null check (paise >= 0),
  unit text not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, ingredient_id)
);

comment on table public.ingredient_prices is
  'Prices the household actually paid. Never a live market quote.';

-- ── meal plans ──────────────────────────────────────────────
create table if not exists public.meal_plan_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  plan_date date not null,
  slot text not null check (slot in ('breakfast', 'lunch', 'snacks', 'dinner')),
  kind text not null default 'recipe' check (kind in ('recipe', 'leftover', 'outside')),
  recipe_id text,
  label text not null,
  servings integer not null default 1 check (servings between 1 and 50),
  guests integer not null default 0 check (guests between 0 and 50),
  locked boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, plan_date, slot)
);

create index if not exists meal_plan_entries_user_date
  on public.meal_plan_entries (user_id, plan_date);

-- ── grocery lists + purchases ───────────────────────────────
create table if not exists public.grocery_lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  mode text not null check (mode in ('quick', 'household', 'plan')),
  total_paise integer check (total_paise is null or total_paise >= 0),
  people integer,
  days integer,
  items jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists grocery_lists_touch on public.grocery_lists;
create trigger grocery_lists_touch
  before update on public.grocery_lists
  for each row execute function public.ruchi_touch_updated_at();

create table if not exists public.grocery_purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  list_id uuid references public.grocery_lists (id) on delete set null,
  total_paise integer not null check (total_paise >= 0),
  item_count integer not null default 0 check (item_count >= 0),
  idempotency_key text not null,
  note text,
  at timestamptz not null default now(),
  unique (user_id, idempotency_key)
);

-- ── budget, expenses, preferences ───────────────────────────
create table if not exists public.household_budgets (
  user_id uuid primary key references auth.users (id) on delete cascade,
  monthly_budget_paise integer not null default 0 check (monthly_budget_paise >= 0),
  household_size integer not null default 2 check (household_size between 1 and 50),
  updated_at timestamptz not null default now()
);

create table if not exists public.expense_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  amount_paise integer not null check (amount_paise > 0),
  category text not null default 'groceries' check (category in ('groceries', 'eating-out', 'other')),
  note text,
  idempotency_key text,
  at timestamptz not null default now()
);

create unique index if not exists expense_records_idempotency
  on public.expense_records (user_id, idempotency_key)
  where idempotency_key is not null;
create index if not exists expense_records_user_at
  on public.expense_records (user_id, at desc);

create table if not exists public.user_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  language text not null default 'en' check (language in ('en', 'te', 'mixed')),
  spice text not null default 'medium' check (spice in ('mild', 'medium', 'hot')),
  dislikes text[] not null default '{}',
  equipment text[] not null default '{}',
  updated_at timestamptz not null default now()
);

-- ── cooking sessions ────────────────────────────────────────
create table if not exists public.cooking_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  session_token text not null,
  recipe_id text not null,
  step_index integer not null default 0 check (step_index >= 0),
  step_count integer not null default 0 check (step_count >= 0),
  servings integer not null default 1 check (servings between 1 and 50),
  started_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (user_id, session_token)
);

drop trigger if exists cooking_sessions_touch on public.cooking_sessions;
create trigger cooking_sessions_touch
  before update on public.cooking_sessions
  for each row execute function public.ruchi_touch_updated_at();

-- ── RLS ─────────────────────────────────────────────────────
do $$
declare
  t text;
begin
  foreach t in array array[
    'pantry_items',
    'inventory_transactions',
    'ingredient_prices',
    'meal_plan_entries',
    'grocery_lists',
    'grocery_purchases',
    'household_budgets',
    'expense_records',
    'user_preferences',
    'cooking_sessions'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_owner_select', t);
    execute format('drop policy if exists %I on public.%I', t || '_owner_insert', t);
    execute format('drop policy if exists %I on public.%I', t || '_owner_update', t);
    execute format('drop policy if exists %I on public.%I', t || '_owner_delete', t);
    execute format(
      'create policy %I on public.%I for select using (auth.uid() = user_id)',
      t || '_owner_select', t
    );
    execute format(
      'create policy %I on public.%I for insert with check (auth.uid() = user_id)',
      t || '_owner_insert', t
    );
    execute format(
      'create policy %I on public.%I for update using (auth.uid() = user_id) with check (auth.uid() = user_id)',
      t || '_owner_update', t
    );
    execute format(
      'create policy %I on public.%I for delete using (auth.uid() = user_id)',
      t || '_owner_delete', t
    );
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end;
$$;

-- Signed-out clients cannot even probe the shape of these tables.
revoke all on public.pantry_items from anon;
revoke all on public.inventory_transactions from anon;
revoke all on public.ingredient_prices from anon;
revoke all on public.meal_plan_entries from anon;
revoke all on public.grocery_lists from anon;
revoke all on public.grocery_purchases from anon;
revoke all on public.household_budgets from anon;
revoke all on public.expense_records from anon;
revoke all on public.user_preferences from anon;
revoke all on public.cooking_sessions from anon;
