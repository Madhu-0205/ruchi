-- ═════════════════════════════════════════════════════════════
-- RUCHI — server-scheduled cooking timer push (migration 0013)
-- ═════════════════════════════════════════════════════════════
-- A cooking step timer must alert even after the tab is closed. Page
-- code cannot run then, and Notification Triggers never shipped. So the
-- server stores one pending row per browser push subscription and a
-- scheduled route (/api/notifications/timers) sends the push at the
-- stored deadline.
--
-- Design rules:
--  • Rows are written and read only by server routes with the service
--    role key. RLS is enabled with NO policies; anon/authenticated have
--    no direct table access.
--  • The subscription is stored on the timer row. Starting a timer is
--    explicit user consent for THAT timer, independent of the optional
--    Profile notification opt-in.
--  • A browser subscription has at most one pending timer: a new
--    schedule cancels any older pending row for the same endpoint.
--  • Cancelling needs the high-entropy token returned once to the
--    client; only its SHA-256 hash is stored.
--  • The timer copy (title/body/deep link) is built server-side from
--    the recipe catalog, never accepted from the client.
--  • Old settled rows are pruned by the scheduled route.

create table if not exists public.cooking_timer_push (
  id uuid primary key default gen_random_uuid(),
  timer_tag text not null
    constraint cooking_timer_push_tag check (char_length(timer_tag) between 1 and 200),
  recipe_id text not null,
  step_index int not null
    constraint cooking_timer_push_step_index check (step_index >= 0),
  step_count int not null
    constraint cooking_timer_push_step_count check (step_count >= 1),
  deadline timestamptz not null,
  title text not null,
  body text not null,
  deep_link text not null,
  subscription jsonb not null
    constraint cooking_timer_push_subscription_shape
    check (jsonb_typeof(subscription) = 'object'),
  subscription_endpoint text not null,
  cancel_token_hash text not null,
  status text not null default 'pending'
    constraint cooking_timer_push_status
    check (status in ('pending', 'sending', 'sent', 'failed', 'cancelled')),
  attempts int not null default 0
    constraint cooking_timer_push_attempts check (attempts >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  sent_at timestamptz
);

-- The cron route scans pending rows whose deadline has passed.
create index if not exists cooking_timer_push_due
  on public.cooking_timer_push (deadline)
  where status = 'pending';

-- A new schedule cancels the older pending timer for the same browser.
create index if not exists cooking_timer_push_endpoint_pending
  on public.cooking_timer_push (subscription_endpoint)
  where status = 'pending';

create index if not exists cooking_timer_push_updated
  on public.cooking_timer_push (updated_at);

alter table public.cooking_timer_push enable row level security;

-- Deliberately NO policies: only the service role (the timer routes)
-- touches this table. Clients get a schedule id + cancel token from the
-- API instead of direct table access.
revoke all on public.cooking_timer_push from anon;
revoke all on public.cooking_timer_push from authenticated;
