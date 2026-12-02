/*
# Remove the unauthenticated role's privileges on the application tables

1. Plain-English explanation
Every policy in this project targets the `authenticated` role, because the portal
requires sign-in. The `anon` (signed-out) role nonetheless held
SELECT/INSERT/UPDATE/DELETE on all six application tables. Row level security
blocked those requests today only because no policy names `anon`, so the
privileges were one future policy away from exposing member data to the public
internet.

2. Security changes
- REVOKE ALL on `profiles`, `renewals`, `documents`, `notifications`,
  `renewal_status_history` and `audit_logs` from `anon`.

3. Important notes
1. The app never reads or writes these tables while signed out, so no screen is
   affected.
2. Privileges for `authenticated` are untouched.
*/

REVOKE ALL ON public.profiles               FROM anon;
REVOKE ALL ON public.renewals               FROM anon;
REVOKE ALL ON public.documents              FROM anon;
REVOKE ALL ON public.notifications          FROM anon;
REVOKE ALL ON public.renewal_status_history FROM anon;
REVOKE ALL ON public.audit_logs             FROM anon;