# Project memory

## Product intent & audience

- CPECB certification renewal portal at https://www.cpecbrenewal.cpecb.ph/ (welcome heading now says "CPECB Portal", not "Renewal Portal").
- Two primary user segments:
  - Renewal applicants: existing CPECB members with a certification number; sign in via main portal, no dedicated signup.
  - First-time applicants: no existing CPECB ID; dedicated signup routes (preserved even though login-page links were removed):
    - General first-time: /new-member-signup
    - CCPE 2021 onwards graduates: /ccpe-2021-onwards-signup
- Signed-in users access a dashboard with a "Renew Certification" button launching a renewal wizard.
- Login page targets existing-member sign-in plus registration for already-certified users; it no longer advertises first-time application flows.
- Left-panel copy (current, exact):
  - Heading: "Welcome to the CPECB Portal" (two lines).
  - Description: "Apply for and renew your CCPE and PCPE certifications online through a secure and streamlined digital renewal process."

## Brand personality & voice

- Production-grade, polished, non-generic presentation expected.

## Visual design & UX direction

- JSX + Tailwind CSS; Lucide React for icons/logos; no extra UI packages unless requested.
- Login page: desktop 50/50 split layout.
  - Left column: logo top left, copyright bottom left; welcome heading and description centered vertically, nudged slightly above midpoint, with three statistics tiles.
  - Right column: centered white Sign In panel, ~600 px wide on desktop with responsive side margins; fields, Sign In button, and registration card fill the panel's inner width; portal tagline directly below the panel.
- Single sky-blue registration card below the Sign In button: thin blue border, rounded corners, centered text — exact copy: "Already certified and want to renew and don't have an account?" with prominent blue "Register here" link.
- Three-card announcement layout was removed and replaced by the single register card; no leftover empty space.
- Fit target: complete login page fits without vertical scrolling at 1366×768 and 1440×900 at 100% zoom; compact spacing; normal scrolling on smaller screens, high zoom, or with validation messages; no clipping or horizontal overflow.

## Decisions, constraints & rationale

- Auth backend: Supabase (inferred from reset flow implementation).
- Forgot-password flow implemented end-to-end (request reset link via email, recovery routing, new-password page, redirect to sign-in).
- Renewal applicants reuse the standard login flow rather than a separate signup.
- First-time application cards removed from login page only; both application routes preserved.
- Preserved sign-in behavior, password visibility toggle, Remember me, and Forgot password through the layout change; unused props cleaned up.
- Welcome heading rebranded to "Welcome to the CPECB Portal"; description updated to lead with "Apply for and renew…"; build verified passing after both copy changes.

## Open questions & assumptions

- Assumes Supabase project/env vars are configured for auth email templates and recovery redirects.
- Full renewal wizard steps and form fields not yet documented.
- CCPE 2021 vs general signup eligibility logic differences not yet confirmed; year-based segmentation is display text only.
- Single-card split layout not yet visually verified by the user at 1366×768 / 1440×900; controls and "Register here" link should be spot-checked in preview.