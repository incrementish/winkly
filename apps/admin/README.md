# Chatter — Admin (Payload CMS)

This app is the **admin/management backend** for Chatter. It is built with [Payload CMS](https://payloadcms.com) on Next.js. Super-admins manage rooms, bans, reports, accounts and published legal text here. The working end-user client lives in `apps/web` and connects through `apps/chat-server`, never directly to Payload.

The admin navigation includes Moderation alongside Rooms, Members & media, Staff & access, and Site content. See [CMS improvements](CMS-IMPROVEMENTS.md) for the ongoing usability work.

Member and staff screens explain account roles and deletion effects, with links to related profile photos and member reports. Gallery storage cleanup is best-effort and failures are logged; reports and bans may outlive a member account. Removing a service account can interrupt the chat server.

**Moderation** brings reports and bans together. The Needs review and All reports tabs include public-message, person and private-message reports; search by person or room and filter by type and outcome. Open a report to see all reliably linked reports and retained evidence for that identity in one case. Matches use recorded identities and member IDs, not nicknames or shared addresses, and may describe separate incidents. Some guest visits cannot be linked. Conflicting member identities prevent a shared decision. Private-message evidence and its outcome appear only while the evidence is unexpired; ordinary private conversations remain inaccessible.

Choose one decision for all reports shown, including previously resolved reports, and confirm it. Reports added or changed since the case was loaded require a reload. Dismissing or marking actioned without a ban does not hide or restore messages. Private reports created before review outcomes were added show **No recorded outcome** until reviewed. The public-message visibility shown is the last visibility recorded when a report arrived, not necessarily its current visibility; older reports can show Unknown.

The case displays matching active, expired and permanent bans and linked historical bans. For a ban decision, choose whether to keep or update a matching existing ban; shortening one or keeping an expired one requires additional confirmation. Otherwise, a new ban uses the member ID when available and enabled, or a single unambiguous retained public identifier. Address bans can affect others on the same address, and retained addresses may be outdated. The decision and ban are applied in one transaction; existing report-to-ban links are preserved. Enforcement reaches the chat server on its next sync.

Deploy the `moderation_workspace` migration and updated CMS before the chat server change that records message visibility. No visibility or private-review outcome is inferred for existing records. Rolling back the migration removes the new outcomes and report-to-ban links.

Report records link to other reports about the same identity or member. Person reports link to retained public-message reports when the message, room and sender match. New member private-message reports also include the reporter's existing public identifier on the expiring evidence record, allowing an exact match without extending evidence retention. Older member reports without that identifier offer a possible-match search instead; its results may be unrelated. Guest private-chat evidence is not stored in the CMS.

Apply the `add_private_report_reporter_tag` migration before deploying this private-evidence linking change. Older chat servers continue to create unlinked reports until updated; older CMS deployments ignore the additional service request field.

Member-ID bans are disabled by default. Deploy the chat server with member-ban support first, then apply the `member_bans` migration and set `MEMBER_BANS_ENABLED=true` for the admin only after every chat-server instance is updated. With root environment configuration, add `LOCAL_ADMIN_MEMBER_BANS_ENABLED=true` or `PROD_ADMIN_MEMBER_BANS_ENABLED=true` and run `npm run env:generate`. Older chat servers cannot enforce member-ID bans and reject the ban-list response. Review and publish privacy text covering direct account identifiers in bans before enabling them. Member IDs remain in ban records until those records are deleted, including after expiry. Rolling back the migration requires removing or converting member-ID bans first.

It is one workspace inside the root npm-workspaces monorepo (`apps/*`), not a standalone project — commands below are meant to be run either from here or via `npm run <script> --workspace apps/admin` from the repo root.

## Stack

- [Payload CMS](https://payloadcms.com) 3 + Next.js (App Router)
- **Postgres** adapter (`@payloadcms/db-postgres`) — not MongoDB, despite what the default Payload template docs say
- Profile-photo metadata and moderation; image bytes are processed by the chat server and kept in private R2 storage.

## Collections

- **`Admins`** — auth-enabled. `role` is `super-admin` (can log into `/admin`), `moderator` (a chat moderator: signs in through the chat app, never the admin panel) or `service` (API-key-only, used by `apps/chat-server` to call Payload). Only `super-admin`s can access the admin panel or manage other admin accounts. Their picture editor uses the same avatar and photo picker as member accounts. `displayName` (2-24 letters, digits, spaces, `_`, `.`, `-`; unique) is the name a moderator chats under and is required for moderators. Reading is limited: `super-admin` and `service` read every account, anyone else only their own. A moderator's role takes effect in the chat when they next sign in, and a removed moderator is signed out of the chat within one sync interval of the chat server (30 seconds by default).
- **`PublicRooms`** — chat room configuration (name, slug, optional max members, slow mode, description). Leave max members empty for an unlimited room. Slow mode is the number of seconds a guest must wait between messages: it defaults to 10 for new rooms, and leaving it empty uses the chat server's default (10 seconds unless `DEFAULT_SLOW_MODE_SECONDS` is set), so no room is without a wait. Both numbers must be whole numbers of 1 or more. Publicly readable (no auth) so the chat client can list rooms; writes are `super-admin`-only.
- **`Bans`** — hashed-identifier or member-ID ban list. Readable only by `service`/`super-admin` roles; writes are `super-admin`-only.
- **`Reports`** — reported public messages, sender hashes, reasons, counts and review status; retained for the configured report-retention period (90 days by default).
- **`Person reports`** — identity, reason and optional explanation for general reports without message evidence; visible to super-admins for 30 days, with review status.
- **`Users`** — member accounts, including private unique usernames, shared public display names, profile data, optional password hashes and saved preferences. Members are not Payload admin users. Credential and preference fields have narrower service-only access. Birth dates are visible to super-admins, but never public. Super-admins can crop and upload images up to 10 MB or select an avatar in the user editor. Changes take effect on Save; replacing an uploaded photo deletes it from storage.
- **`ProfilePhotos`** — all uploaded member and staff photos, including pending profile changes, with thumbnails, owner and byte size. Only super-admins can browse/delete them in the panel; the service account creates metadata. Deleting a photo removes its R2 object and clears the owner's selected picture if it matches. Deleting an account removes its photos too. Configure the matching `PROFILE_PHOTOS_R2_*` settings and `PROFILE_PHOTOS_API_URL` in `.env` (local API: `http://localhost:4000`). Missing storage configuration makes deletion fail explicitly. See [profile-photo setup](../../deploy/runbook.md#profile-photos).
- **`StaffProviderLinks` / `MemberProviderLinks`** — provider identities explicitly linked to staff or member accounts; accounts are never merged solely because email addresses match.
- **`StaffProfiles`** — service-only extended staff profile fields and gallery. Staff can read and edit only their own profile through the chat server.
- **Member features** — service-only contact permissions, introduction quota receipts and expiring inbox messages. Regular moderators and super-admins cannot browse ordinary inbox content. Only explicitly submitted `MemberMessageReports` evidence is available to super-admins, for 30 days. Deleting an account removes its contacts, messages and quota receipts; submitted evidence retains only its selected content and account identifiers until its original expiry.

The service-only `/api/member-actions` endpoint uses Postgres transaction-scoped account locks in a stable order. An introduction and its quota receipt commit together; consent is stored independently of expiring text. Account deletion takes the same ID locks and an exclusive transaction gate, preventing bulk-delete deadlocks with contact operations. Chat-server reads filter expiry immediately and maintenance removes expired text every five minutes.

The `add_paused_sidebar` migration stores per-participant saturated sidebar checkpoints on member contacts. Capped sidebar requests stop recounting at 5+ until the participant opens, reads or hides the conversation. The checkpoint stores no message text; expired or deleted previews are omitted.

Blocking without an introduction creates only a block record, not messaging consent. After both sides have unblocked, either can send a new request; reopening is available only for a real declined request.

Declined requests are removed from chat lists but remain visible in an open conversation until their sender-selected expiry. The recipient can reconsider, block or report; the original sender may request again seven days after the decline. Each decline remains in the recipient's conversation history until the contact is deleted and is not disclosed to the sender. Apply the `declined_request_retry` migration before deploying. The published privacy text must be reviewed and updated to describe the retry policy and decline history.

Blocking or reporting removes the actor's favorite for that person in the same transaction. Favoriting a blocked contact or a person with an active own report is rejected. Unblocking or withdrawing a report does not restore the favorite; the actor may add it again after the restriction is removed.

Private `profile`, `conversation` and `message-reports` replies include only the authenticated reporter's own unexpired message-report evidence, reason, note and date. Reads filter by reporter and target; the other participant never receives report details. Evidence remains available for the existing 30-day report window even after the original message expires or a reported introduction is cleared. `person-reports` exposes reporter-owned legacy private reports to the unified chat-server flow. Withdrawal deletes that actor's message reports and removes only their block; ordinary unblocking is refused while their reports remain active.

Apply the `unified_person_reports` migration before deploying unified reporting. It adds a nullable JSON message-reference field to canonical person reports; validation permits up to twenty room/private references and never stores another copy of private message text. Authorized moderation can correlate these references with the existing public/private report collections. The chat-server resolves reporter-owned evidence within its existing retention window.

The `member_conversation_events` migration adds private contact event history. Apply it before deploying the revised conversation endpoints. Blocking, reporting, unblocking and person-report withdrawal append events in the same transaction as the contact restriction. Participants can still read unexpired accepted-chat messages while blocked, but cannot send or react. Events remain visible for 24 hours after the action, including after unlocking; old entries are discarded on the next event write. Only the actor sees report/withdrawal labels; the other participant sees generic block/unblock events. General report evidence still belongs to the chat-server's reporting workflow, not this service-only contact action.

Following/followers have been retired. The `remove_member_follows` migration drops the old follow table and its document-lock relationship; existing follows are discarded. Rolling back recreates an empty table, not the deleted relationships. Profiles, blocks and message consent are unchanged.

The `report_explanations` migration adds optional private-report explanations and public-report note rows, with cascading deletion when their report is pruned. Private reporting stores the original message, reason and optional explanation and blocks the sender in one transaction; failed blocking rolls the report back too. The blocked-people endpoint exposes only the actor's own blocks and their own unexpired report context. Public-report explanations are appended through service-only `/api/report-notes`, serialized per message, and retained only with the existing public report. Explanations are limited to 1,000 characters. Publish the revised localized privacy text before deploying this change.

The `person_reports` migration adds general reports without message evidence. The chat-server verifies identities, saves the report and then blocks the target; failed steps are surfaced and retries reuse the same record. Expired records are hidden from super-admins immediately and pruned by the member maintenance job. The updated privacy seed does not overwrite existing published legal text; publish the revised localized privacy policy before deployment.

Before deploying member messaging, publish the reviewed **2026-12-02** legal revision using the existing [legal publication workflow](../../deploy/runbook.md#terms-and-privacy). Ordinary seeding does not overwrite an existing publication. Backups can contain stored inbox messages for their 30-day backup retention; the new privacy text distinguishes this from in-product expiry.

## Legal publishing

The localized **Terms and privacy** global holds published terms, privacy text, contact email and the acceptance version. It supports drafts and version history. A draft is not public; publishing reaches the chat-server cache on its next sync.

`src/seed/legal/` contains the reviewed English, Danish and German defaults. Ordinary seeding fills only an empty global and never overwrites an existing publication. Use the explicit preflight/backup/publication workflow in [the runbook](../../deploy/runbook.md#terms-and-privacy) to apply a reviewed update to local or live data. The October 25, 2026 revision covers password/provider accounts, browser drafts, YouTube and Turnstile.

## Local setup

The admin panel displays timestamps in 24-hour time.

1. From the **repo root**, start Postgres + Redis:
   ```
   docker compose up -d
   ```
2. Use `npm run setup` from the repo root, or configure the root `.env` and run `npm run env:generate` after installing dependencies. `LOCAL_ADMIN_` settings supply the database URL and Payload secret; `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` are shared with the production seed. The app validates its environment at startup and lists every invalid variable in one error.
3. From the **repo root**, install dependencies (this is an npm workspace, not pnpm):
   ```
   npm install
   ```
4. Start the dev server:
   ```
   npm run dev --workspace apps/admin
   ```
   (or `npm run dev:admin` from the repo root, or just `npm run dev` from inside this folder)
5. Open http://localhost:3000/admin
6. Create the first super-admin by running the seed script instead of the on-screen signup form:
   ```
   npm run seed --workspace apps/admin
   ```
   Log in with the `SEED_ADMIN_EMAIL`/`SEED_ADMIN_PASSWORD` from your `.env`.

## Scripts

See `package.json` for the full list. Common ones: `dev`, `build`, `start`, `seed`, `generate:types`, `test:int` (Vitest), `test:e2e` (Playwright), `migrate`, `migrate:create`, `migrate:status`.

The dashboard's Management cards widget describes each area and shows the moderation review queue count,
which includes private reports without a recorded outcome.
The dashboard remains customizable; existing saved layouts can be edited to add Management cards
or reset to use the new default.

## Database migrations

Postgres connections are pooled and reused. Idle connections expire after 60 seconds, allowing reuse across the chat server's default 30-second cache refresh instead of reconnecting each time. TCP keepalive starts after 10 seconds of inactivity to help detect broken connections.

Public rooms have a category for the new frontend's room sections. Existing rooms default to Casual and can be
recategorized in Payload without replacing their records.

In each public room, use **Is Region** to place it below the location divider and **Display Order** to control its
position within that group. Lower numbers come first; unordered rooms follow alphabetically. Set matching orders for
locations across categories to keep them consistent.

On the public rooms screen, **Reorder rooms and categories** previews changes before saving. Drag a room row or category
handle, or open it for keyboard-accessible options to move up, down, or to another category or section. A save is all-or-nothing and rejects an
outdated room list. If another edit causes a conflict, review the retained preview, discard it, and redo the change
against the latest list. An unsaved preview can be restored after navigating back or reloading in the same browser tab.
Reordering cannot be saved while another administrator is editing an affected room; the preview remains available.
Individual room forms also reject stale saves. Copy any unsaved edits before reloading the form after a conflict.
The website receives saved order changes on the chat server's next sync (30 seconds by default).

An empty database is seeded with the prototype rooms. To add any missing prototype rooms to an existing database, run
`npm run seed:rooms --workspace apps/admin`. Existing rooms are left unchanged.

For local CMS testing, run `npm run seed:local-samples --workspace apps/admin`. This separate,
repeatable command creates sample members, staff, galleries, reports and bans without changing
other accounts. Guests are represented in reports because guest sessions are not stored accounts.
Sample member provider identities are fictional and cannot be used to sign in; sample staff
passwords are random. The command refuses production mode
and requires the root `.env` local database URL to match a loopback connection without URL options.
It is not part of the production seed. Gallery samples are stored in the local database; sample
profile photos are kept under the ignored `apps/web/local-images/cms-profile-photos/` directory
and never uploaded to R2. Normal photo uploads still use the configured R2 bucket. The command
requires the five local development images in `apps/web/local-images/1.webp` through `5.webp`.

To replace the configured seed admin's extended profile with local sample data, run
`npm run seed:staff-profile --workspace apps/admin`. This requires `SEED_ADMIN_EMAIL`
and the five local development images in `apps/web/local-images/1.webp` through
`5.webp`; it updates only that admin's profile and does not change their password.
If you have images in the former `apps/web/prototype/local-images/` directory, move
them to `apps/web/local-images/` before running the command.
Apply the staff-profile migration first.

Schema changes live in `src/migrations`. `next dev` pushes collection changes to your local database on its own; do not point it at production. Production never pushes schema automatically: the configured `prodMigrations` applies committed migrations when Payload starts. For an explicit migration run:

```
npm run migrate --workspace apps/admin
```

When you change a collection (a field, an index, a new collection), create a migration and commit it together with the change:

```
npm run migrate:create --workspace apps/admin -- add_room_topic
```

CI applies the migrations to an empty database and fails if the collections differ from them, so a forgotten migration is caught before it reaches a deployment. A local database that was created by `next dev` has no migration history; recreate it (`docker compose down -v`, then `up -d`) before trying `migrate` on it.

## Questions

If you have Payload-specific questions, see the [Payload docs](https://payloadcms.com/docs) or their [Discord](https://discord.com/invite/payload).
