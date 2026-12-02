# Project memory

## Product intent & audience

- CPECB certification renewal portal at https://www.cpecbrenewal.cpecb.ph/
- Two primary user segments:
  - Renewal applicants: existing CPECB members with a certification number; sign in via main portal, no dedicated signup.
  - First-time applicants: no existing CPECB ID; dedicated signup routes.
    - General first-time: /new-member-signup
    - CCPE 2021 onwards graduates: /ccpe-2021-onwards-signup
- Signed-in users access a dashboard with a "Renew Certification" button that launches a renewal application wizard.

## Brand personality & voice

- Production-grade, polished, non-generic presentation expected.

## Visual design & UX direction

- JSX + Tailwind CSS for styling; Lucide React for icons/logos.
- No extra UI theme or icon packages unless explicitly requested.
- Design should feel bespoke and fully featured, not template-like.

## Decisions, constraints & rationale

- Auth backend: Supabase (inferred from reset flow implementation).
- Forgot-password flow implemented end-to-end (request reset link via email, handle recovery routing, new-password page, redirect to sign-in).
- Renewal applicants reuse the standard login flow rather than a separate signup.
- Build verified passing after changes.

## Open questions & assumptions

- Assumes Supabase project/env vars are configured for auth email templates and recovery redirects.
- Full renewal wizard steps and form fields not yet documented.
- CCPE 2021 onwards signup may have eligibility logic distinct from general signup; details not yet confirmed.