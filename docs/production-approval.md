# FlexFlow production approval

Brand baseline: `b5e60c3`. Production origin: `https://memoflow-wine.vercel.app/`.

## Candidate scope

Use the root Next.js project and its existing build command. For a production promotion, create a web-only release branch from current main and include the web files from the reviewed diff: app, components, public, lib/product-actions.ts and the PWA regression test. Keep the Expo app, nested lockfile, EAS settings and brand handoff archive on the development branch. Build and test the exact web-only revision again before promotion.

The development diff contains no database migration, domain configuration, application identity change or account storage migration. Existing browser sessions stay scoped to their current origin. Preview-origin sessions are independent.

## Gates

- Local Next.js production build and ESLint.
- PWA install and activation test: cache reload, app-owned cache cleanup and private request exclusion.
- Shared behavior tests: Today order and denominator, date rollover, recurring adjustment history, LeetCode parsing and product shortcut validation.
- Pending authenticated acceptance: sign-in/sign-up with a permitted test account, Dashboard, settings/about, dark and custom themes, and create/edit/delete or restore flows for every feature. Use an isolated environment for mutations.
- Pending hosted acceptance: use an authenticated Vercel Preview deployment. Record the deployment URL and commit, and verify it without promoting it.
- Pending installed PWA acceptance: update an old installed build on the same origin, verify icon refresh, offline fallback and session continuity.

## Promotion and rollback

Before promotion, record the active production deployment ID and URL in Vercel and confirm that it remains available for rollback. Obtain release approval after the gates pass. Promote the tested preview and keep the existing domain and Supabase configuration.

If rollback is required, restore the recorded production deployment. Reverting server assets may leave a newer service worker installed. If that occurs, publish the previous artwork and shell with a cache generation greater than the candidate's `memoflow-v5` and verify the rollback on an already-installed PWA. Retain the same origin and authentication storage.
