-- Starts the GitHub Actions daily pipeline on a fixed schedule from here,
-- instead of relying on GitHub's own `schedule:` trigger. GitHub treats
-- scheduled runs as best effort: from 2026-12-06 to 12-18 only ~1-2 of the
-- 8 daily runs actually started, hours late. A workflow_dispatch call
-- through GitHub's API starts within seconds, so pg_cron makes that call.
--
-- Needs a GitHub fine-grained token (this repo only, Actions: read and
-- write) stored in Vault under the name 'github_dispatch_token'. It's
-- read on every call, so rotating it is just updating the Vault secret:
--   select vault.create_secret('<token>', 'github_dispatch_token');
--   -- or, to rotate:
--   select vault.update_secret(
--     (select id from vault.secrets where name = 'github_dispatch_token'),
--     '<new token>');
--
-- Checking it works:
--   select * from cron.job_run_details order by start_time desc limit 5;
--   select status_code, content from net._http_response order by created desc limit 5;
--   (GitHub answers a successful dispatch with 204 and an empty body.)

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Not in `public`: everything there is callable through the PostgREST API,
-- and this function reads a secret and starts the pipeline.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.trigger_daily_pipeline()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  token text;
begin
  select decrypted_secret into token
  from vault.decrypted_secrets
  where name = 'github_dispatch_token';

  if token is null then
    raise exception 'Vault secret github_dispatch_token is missing — see migration 20261218000000';
  end if;

  return net.http_post(
    url := 'https://api.github.com/repos/dasilvaandrei/videoMaker/actions/workflows/daily-pipeline.yml/dispatches',
    body := jsonb_build_object('ref', 'main'),
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || token,
      'Accept', 'application/vnd.github+json',
      'X-GitHub-Api-Version', '2022-11-28',
      'User-Agent', 'videomaker-pg-cron',
      'Content-Type', 'application/json'
    ),
    timeout_milliseconds := 10000
  );
end;
$$;

revoke all on function private.trigger_daily_pipeline() from public, anon, authenticated;

-- Same cadence the workflow's GitHub schedule asked for: every 3 hours at
-- :17 UTC, 8 runs a day. The pipeline's own 6-uploads-per-24h cap still
-- protects the YouTube API quota. Re-running this migration replaces the
-- job rather than adding a second one.
select cron.unschedule(jobid) from cron.job where jobname = 'daily-pipeline-dispatch';
select cron.schedule(
  'daily-pipeline-dispatch',
  '17 */3 * * *',
  'select private.trigger_daily_pipeline()'
);
