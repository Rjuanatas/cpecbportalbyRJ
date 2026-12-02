create table public.application_email_outbox (
  id bigint generated always as identity primary key,
  renewal_id uuid not null references public.renewals(id) on delete cascade,
  event text not null check (event in ('submitted', 'recommended_approval')),
  recipient text not null,
  state text not null default 'pending' check (state in ('pending', 'sending', 'sent', 'failed', 'uncertain')),
  attempts integer not null default 0,
  available_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  failure_reason text,
  unique (renewal_id, event)
);

alter table public.application_email_outbox enable row level security;
revoke all on public.application_email_outbox from public, anon, authenticated;
grant select, update on public.application_email_outbox to service_role;

create function public.enqueue_application_email()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status::text not in ('submitted', 'recommended_approval') then
    return new;
  end if;

  -- Submission history is written after validation by both first-time wizards.
  insert into public.application_email_outbox (renewal_id, event, recipient)
  select r.id, new.status::text,
         coalesce(nullif(btrim(p.communication_email), ''), nullif(btrim(p.email), ''))
  from public.renewals r
  join public.profiles p on p.id = r.member_id
  join public.profiles actor on actor.id = new.changed_by
  where r.id = new.renewal_id
    and r.application_type = 'first_time'
    and r.status::text = new.status::text
    and (
      (new.status::text = 'submitted' and new.changed_by = r.member_id)
      or (new.status::text = 'recommended_approval'
          and actor.role::text = 'officer' and new.changed_by = r.reviewed_by)
    )
    and coalesce(nullif(btrim(p.communication_email), ''), nullif(btrim(p.email), '')) is not null
  on conflict (renewal_id, event) do nothing;
  return new;
end;
$$;

revoke all on function public.enqueue_application_email() from public, anon, authenticated;

create trigger enqueue_application_email
after insert on public.renewal_status_history
for each row execute function public.enqueue_application_email();

create function public.claim_application_emails()
returns setof public.application_email_outbox
language plpgsql set search_path = ''
as $$
begin
  -- A worker that lost its response may already have sent the message.
  update public.application_email_outbox
  set state = 'uncertain', failure_reason = 'Worker stopped before recording delivery', updated_at = now()
  where state = 'sending' and updated_at < now() - interval '10 minutes';

  return query
  with next_jobs as (
    select id from public.application_email_outbox
    where state = 'pending' and available_at <= now()
    order by id limit 20 for update skip locked
  )
  update public.application_email_outbox as job
  set state = 'sending', attempts = job.attempts + 1, updated_at = now()
  from next_jobs
  where job.id = next_jobs.id
  returning job.*;
end;
$$;

revoke all on function public.claim_application_emails() from public, anon, authenticated;
grant execute on function public.claim_application_emails() to service_role;
