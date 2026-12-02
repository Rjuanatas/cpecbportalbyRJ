create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule('send-application-status-emails', '* * * * *', $job$
  select net.http_post(
    url := rtrim(project.decrypted_secret, '/') || '/functions/v1/send-application-status-emails',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || worker.decrypted_secret
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 55000
  )
  from vault.decrypted_secrets project
  cross join vault.decrypted_secrets worker
  where project.name = 'application_email_project_url'
    and worker.name = 'application_email_worker_secret'
    and exists (
      select 1 from public.application_email_outbox
      where (state = 'pending' and available_at <= now())
         or (state = 'sending' and updated_at < now() - interval '10 minutes')
    );
$job$);
