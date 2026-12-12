# Application status emails

The portal queues one receipt per first-time certification application and one update when an officer recommends it for approval. Both first-time application wizards use this flow. The recipient is the communication email on file, with the account email as a fallback.

## Deployment

1. In Hostinger, provision a Mail API key authorized for gfr.application@cpecb.ph and confirm that mailbox's resource ID.
2. Set the Edge Function secrets `HOSTINGER_MAIL_API_KEY`, `HOSTINGER_APPLICATION_MAILBOX_ID`, and `APPLICATION_EMAIL_WORKER_SECRET`. Generate a dedicated high-entropy worker secret. Keep these values out of the repository.
3. Apply the two database migrations to the linked Supabase project. Deploy `send-application-status-emails` with the JWT setting in `supabase/config.toml`. The worker verifies its own bearer secret.
4. Add the HTTPS Supabase project URL in Vault as `application_email_project_url`. Add the same worker secret from step 2 in Vault as `application_email_worker_secret`. The database scheduler starts requesting the worker once a minute when jobs are due and both Vault entries exist.
5. Test with a controlled applicant mailbox. Submit one application and verify the receipt. Recommend it for approval as an officer and verify the separate update. Retrying either event should leave one outbox row per event. Also verify an invalid application sends no email.

Inspect `public.application_email_outbox` as an administrator. A sent state means Hostinger accepted the message. Before requeueing an uncertain job, check the sending mailbox's Sent folder because the provider may have accepted the original request. Historical applications are not backfilled.
