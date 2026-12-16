-- ═════════════════════════════════════════════════════════════
-- RUCHI — one Supabase Cron job for cooking timer push
-- ═════════════════════════════════════════════════════════════
-- Run this in the Supabase SQL editor after migration 0013 is
-- applied and the Vault secrets exist. The job calls
-- /api/notifications/timers once a minute through pg_net.
--
-- Vault secrets (Project Settings → Vault), never stored here:
--   timer_dispatch_url   = https://<staging-preview-host>/api/notifications/timers
--   cron_secret          = same value as CRON_SECRET in Vercel Preview
-- Optional (needed when Vercel Deployment Protection is on):
--   vercel_bypass_secret = Protection Bypass for Automation secret
--
-- Verify the latest calls:
--   select id, status_code, left(content::text, 400) as body, created
--     from net._http_response
--    order by created desc
--    limit 5;

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Keep exactly one job with this name.
select cron.unschedule(jobid)
  from cron.job
 where jobname = 'ruchi-timer-push';

select cron.schedule(
  'ruchi-timer-push',
  '* * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret
              from vault.decrypted_secrets
             where name = 'timer_dispatch_url'
             limit 1),
    headers := jsonb_strip_nulls(jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret
                                        from vault.decrypted_secrets
                                       where name = 'cron_secret'
                                       limit 1),
      'x-vercel-protection-bypass', (select decrypted_secret
                                       from vault.decrypted_secrets
                                      where name = 'vercel_bypass_secret'
                                      limit 1)
    )),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  )
  where exists (select 1 from vault.decrypted_secrets where name = 'timer_dispatch_url')
    and exists (select 1 from vault.decrypted_secrets where name = 'cron_secret');
  $$
);
