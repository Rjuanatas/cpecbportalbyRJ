# Project memory

## Product intent & audience

- CPECB certification renewal portal at https://www.cpecbrenewal.cpecb.ph/
- Two primary user segments:
  - Renewal applicants: existing CPECB members with a certification number; sign in via main portal, no dedicated signup.
  - First-time applicants: no existing CPECB ID; dedicated signup routes (preserved even though login-page links were removed):
    - General first-time: /new-member-signup
    - CCPE 2021 onwards graduates: /ccpe-2021-onwards-signup
- Signed-in users access a dashboard with a "Renew Certification" button launching a renewal wizard.
- Login page now targets only existing-member sign-in plus registration for already-certified users; it no longer advertises first-time application flows.

## Brand personality & voice

- Production-grade, polished, non-generic presentation expected.

## Visual design & UX direction

- JSX + Tailwind CSS; Lucide React for icons/logos; no extra UI packages unless requested.
- Login page: desktop 50/50 split layout.
  - Left column: logo top left, copyright bottom left; welcome heading, description, and three statistics tiles centered vertically and nudged slightly above the vertical midpoint.
  - Right column: centered white Sign In panel, ~600 px wide on desktop with responsive side margins; fields, Sign In button, and registration card fill the panel's inner width; portal tagline directly below the panel.
- Single sky-blue registration card below the Sign In button: thin blue border, rounded corners, centered text — exact copy: "Already certified and want to renew and don't have an account?" with prominent blue "Register here" link (existing destination for already-certified users).
- Login page previously had a three-card announcement layout (CCPE / general signup / register); superseded — only the register card remains, with no leftover empty space.
- Fit target: complete login page fits without vertical scrolling at 1366×768 and 1440×900 at 100% zoom; compact spacing, natural content height; normal scrolling on smaller screens, high zoom, or when validation messages appear; no clipping or horizontal overflow.

## Decisions, constraints & rationale

- Auth backend: Supabase (inferred from reset flow implementation).
- Forgot-password flow implemented end-to-end (request reset link via email, recovery routing, new-password page, redirect to sign-in).
- Renewal applicants reuse the standard login flow rather than a separate signup.
- Removed the "CCPE Registration Now Open / Apply for CCpE" and "CCpE or PCpE certification / Sign up here" cards from the login page only; both application routes preserved.
- Preserved sign-in behavior, password visibility toggle, Remember me, and Forgot password through the layout change; unused props cleaned up.
- Build verified passing after changes.

## Open questions & assumptions

- Assumes Supabase project/env vars are configured for auth email templates and recovery redirects.
- Full renewal wizard steps and form fields not yet documented.
- CCPE 2021 vs general signup eligibility logic differences not yet confirmed; year-based segmentation is display text only.
- New single-card split layout not yet visually verified by the user at 1366×768 / 1440×900; controls and "Register here" link should be spot-checked in preview.