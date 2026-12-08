# Project memory

## Product intent & audience

- CPECB certification renewal portal at https://www.cpecbrenewal.cpecb.ph/
- Two primary user segments:
  - Renewal applicants: existing CPECB members with a certification number; sign in via main portal, no dedicated signup.
  - First-time applicants: no existing CPECB ID; dedicated signup routes.
    - General first-time: /new-member-signup
    - CCPE 2021 onwards graduates: /ccpe-2021-onwards-signup
- Signed-in users access a dashboard with a "Renew Certification" button that launches a renewal application wizard.
- Login page serves as an entry hub for three actions: new CCPE applications (2021+ grads), general certification applications (CCpE/PCpE, ≤2000 grads), and portal-account registration for already-certified users without accounts.

## Brand personality & voice

- Production-grade, polished, non-generic presentation expected.

## Visual design & UX direction

- JSX + Tailwind CSS; Lucide React for icons/logos; no extra UI packages unless requested.
- Design should feel bespoke and fully featured, not template-like.
- Login page announcement pattern: three equal-width, vertically stacked cards on white background (~24px desktop gap).
  - Card style: light sky-blue bg (#DFF2FC), thin bright-blue border (#1647FF), ~24px rounded corners, no shadow; centered content.
  - Card 1 (tallest): white graduation-cap icon in rounded blue square; heading "CCPE Registration Now Open"; bold blue "Apply for CCpE" link with smaller bold blue caption "For graduates from 2021 onward" beneath it.
  - Card 2: heading, smaller dark-gray caption "…2000 or earlier", then bold blue "Sign up here" → /new-member-signup.
  - Card 3: heading with "Register here" link for already-certified users needing an account.
  - Year captions are display text only (not eligibility logic). Mobile: stacked, reduced padding/fonts, natural heading wrap.

## Decisions, constraints & rationale

- Auth backend: Supabase (inferred from reset flow implementation).
- Forgot-password flow implemented end-to-end (request reset link via email, handle recovery routing, new-password page, redirect to sign-in).
- Renewal applicants reuse the standard login flow rather than a separate signup.
- Login page previously had an announcement box + bottom registration links; replaced by the three-card layout while keeping login form, auth, and workflows intact.
- "Apply for CCpE" card links to the CCPE 2021-onwards application flow (its pre-existing destination).
- Build verified passing after changes.

## Open questions & assumptions

- Assumes Supabase project/env vars are configured for auth email templates and recovery redirects.
- Full renewal wizard steps and form fields not yet documented.
- CCPE 2021 vs general signup eligibility logic differences not yet confirmed; card captions suggest year-based segmentation but are display-only for now.
- New card layout not yet visually verified on desktop/mobile by the user (links and login form should be spot-checked in preview).