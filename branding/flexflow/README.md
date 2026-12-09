# FlexFlow official brand assets

Use the supplied artwork directly. Preserve its aspect ratio, transparency and colors. Use the transparent mark and horizontal wordmark on light surfaces. Use the opaque app tile on dark or visually busy surfaces. The Android foreground and monochrome layers are intended for the adaptive icon mask. Use #2D2B7E for the Android adaptive background.

`product-manifest.json` mirrors the web copy. Its root-relative paths refer to the FlexFlow website. For offline previews use the matching files in this directory. Native download entries remain null until installation artifacts are released.

## Production rollout and rollback

Keep the existing Vercel origin, authentication configuration and app IDs. Validate the candidate deployment and installed PWA before approving production promotion. Retain the previous production deployment. If the release needs to be reversed, restore that deployment and publish a forward service-worker cache revision using the previous artwork if installed clients keep the newer icon. Operating systems may cache home-screen icons until the next manifest refresh.
