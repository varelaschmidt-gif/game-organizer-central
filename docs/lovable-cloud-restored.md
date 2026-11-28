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
