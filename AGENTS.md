<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

# Project rules

## Commit and publication preference

- The user explicitly requested on 2026-11-16 that completed edits to this project be committed, integrated and published by default. Do not ask again for ordinary publication of the authorized changes.
- If the user asks not to commit or not to publish, respect that exception. Preserve unrelated local work, validate the integrated version and apply required compatible database migrations before publishing the dependent frontend. Never force-push or include unrelated work in a release.

- Group access is checked only via security-definer helpers (is_group_member, is_group_admin, has_group_permission) in RLS — avoids recursive policies.
- Privileged writes (create group, invites, joining) go through database RPCs, never direct table inserts — keeps role assignment server-side.
- Any signed-in user with a complete profile may create a group (validated in create_group); group_creator is no longer required. Max 3 admins per group, enforced by a group_members trigger; role changes go through set_group_admin RPC.
- Player-editable vs admin-only columns on players are enforced by a trigger — RLS can't restrict columns.
- Signed-in pages live under src/routes/_authenticated (client-only gate) and share AppShell.
- Event ratings (1-5 stars, admin-only, one 5-star per event via partial unique index) live in event_player_ratings; peer voting table is kept but disabled by its trigger — preserves old votes.
- Supplement lagging generated finance types at the finance-client boundary using checked-in SQL contracts and the existing client; this preserves managed files, sessions, and backend configuration.


## Definitive backend — 2026-11-28

The user authorized Supabase iuwgpfhvauyhxfzlxlbu as the definitive backend and allows discarding test records. This supersedes previous test-copy-only restrictions. All browser and authenticated server connections use src/integrations/supabase/project.ts. Never reconnect to the old Lovable backend using hosting-injected variables. Google OAuth requires provider credentials in the destination dashboard; do not claim it is active without verification. Never commit administrative credentials, database exports or user sessions.


## Active decision — Lovable Cloud restored

The user cancelled the external Supabase migration and explicitly requested Lovable Cloud as the active backend. This supersedes the previous definitive-Supabase section. Keep backend owneaksnqdgpilnhjzwp and the managed Lovable Google OAuth broker. External Supabase iuwgpfhvauyhxfzlxlbu is an inactive test copy; do not reconnect it or continue Google Cloud setup. Preserve the PWA manifest, icons, fullscreen/mobile behavior and all unrelated current features. See docs/lovable-cloud-restored.md for verification.
