# Lovable Cloud restored

The user cancelled the external Supabase migration and asked to keep Lovable Cloud and continue using Rei da Quadra as an installable app.

- Active backend: owneaksnqdgpilnhjzwp, managed by Lovable Cloud.
- Restored the pre-cutover client, authenticated server middleware, administrative client, environment and CLI project reference.
- Google sign-in uses the managed Lovable OAuth broker again. No Google Cloud OAuth setup is required for this path.
- Ranking still accepts the active backend where its migration exists.
- PWA manifest, fullscreen display, icons, latest logo and mobile improvements were preserved.
- No database exports were replayed and no business records were deleted. Each backend retains its own data; there is no continuous synchronization.
- External Supabase remains only as a test copy. Its financial schedule must be disabled as part of this rollback.
- Existing browser sessions may require a new login after switching backend.

Verify the final published JavaScript points to owneaksnqdgpilnhjzwp before declaring rollback completed. Verify HTTPS manifest and icon endpoints before giving installation instructions.

## Checks completed

- Three regression tests passed; production build passed.
- Original Cloud database reachable with six users, three groups and eleven events.
- Cloud finance-generate-monthly-charges schedule remains active. The equivalent schedule in the external test copy was disabled.
- Commit bb63381928880d4ef57350ad0f8ca2198de640c7 restored Cloud connection without rewriting history or modifying the current logo/mobile assets.
- Lovable preview confirmed the same commit, /auth HTTP 200, fullscreen manifest and all three icons HTTP 200. End-to-end Google sign-in was not performed.
- Public HTTPS manifest and all three PNG signatures verified by scripts/check-installable-app.mjs.
- Publication 95eb1ebd-3363-462d-9e5d-190a20392437 verified after propagation: public /auth HTTP 200 and 20 JavaScript modules inspected. Cloud client found, external test client absent; verifier returned exit code 0. An initial check saw the previous version while rollout was pending.
- The compiled local client also contains the Cloud reference and no external Supabase reference.

## Mobile use

The published manifest remains fullscreen with the Rei da Quadra name, start URL / and 192/512/maskable PNG icons. This is an installable web app; no store package or native APK was produced in this rollback. On Android Chrome, open the published URL and use More > Install and create shortcut > Install. Installation and actual Google sign-in require the user's device/account and were not simulated as completed.
