# FlexFlow

Personal Productivity & Life Management. Find your flow.

## FlexHub contract

Read `/product-manifest.json` from the FlexFlow origin when this branch is deployed. Resolve relative logo and web action paths against the declared website origin. Null means unavailable. Version 1.1.0 is a development version with no public native binaries.

Web shortcuts use the allowlisted `open` query parameter. Native shortcuts use the existing `memoflow:///` scheme and the same parameter. They select authenticated UI. They never transport credentials or private content. Test cold start, background resume, sign-in, invalid parameters and repeated invocation on a signed build before announcing the integration.

## Brand and identity

The F and checkmark use Ink #132b35, white and Mint #82eec7. The opaque mark works on light and dark surfaces. Platform masks and the transparent splash have separate PNG exports. Brand colors do not set account theme preferences.

Keep the existing Supabase project, origin, callback URLs, Expo slug, native scheme and package ID. Changing the native ID creates a separate installation and requires new store identity, signing and a plan for locally stored SecureStore data. Existing cloud accounts can sign in again under a separately approved migration. Preserve the associated EAS project for this release.

## Future domain cutover

After approval, add the new domain to Vercel alongside the old one. Verify DNS and HTTPS. Allowlist both origins and callback URLs with Supabase and OAuth providers, and check CORS before updating the canonical URL or Supabase Site URL. Browser auth storage and installed PWA caches are scoped to their origin. Keep the old origin available and expect an explicit sign-in on the new origin. Validate mobile endpoints, web links, PWA install and callbacks before redirecting traffic. Roll back by removing redirects and restoring the old canonical URL and auth defaults while leaving both callback sets allowed.

FlexHub has no confirmed public URL. No link is published.
