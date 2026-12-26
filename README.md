# Winkly

Winkly is a monorepo with a web client, chat server and admin app. The default web client is transitioning from the legacy real-time chat to a new interface.

**The new default frontend is not production-ready.** Its live room directory now connects to live room chat, but this integration needs end-to-end verification and many features remain unavailable. Preview rooms, messages, profiles and most interactions are simulated and do not reach other people. Sign-in and account creation use the configured backend. Do not treat its sample legal text or simulated chat as the live service.

| App                                            | What it is                                                                      |
| ---------------------------------------------- | ------------------------------------------------------------------------------- |
| [apps/web](apps/web/README.md)                 | The client: React, Vite, Tailwind. A static build with SPA routes (`/rooms/x`). |
| [apps/chat-server](apps/chat-server/README.md) | Express and Socket.IO, with Redis. Needs one always-running process.            |
| [apps/admin](apps/admin/README.md)             | Payload CMS on Next.js, with Postgres: rooms, bans and admin accounts.          |

## Run it locally

Needs Node 20 or newer and Docker (Postgres and Redis come from `docker-compose.yml`).

```
npm run setup    # first time only: dependencies, .env files, Postgres and Redis, seed
npm start        # admin :3000, chat-server :4000, web :5173 (npm run stop to stop)
```

`npm start` and `npm run restart` start Docker Desktop automatically on Windows and macOS if needed, then wait for
the Docker engine. The Docker Desktop CLI must be available; on Linux, start the Docker daemon manually. The first-time
setup still requires Docker to be running before `npm run setup`.

The new frontend runs at http://localhost:5173 with `npm run dev:web` and is the default web build. Its source is in
[`apps/web/prototype`](apps/web/prototype). Run the previous frontend separately with `npm run dev:legacy` at
http://localhost:5174; its source is in [`apps/web/legacy`](apps/web/legacy). The standalone `npm run dev:prototype`
alias also uses port 5174, so it cannot run alongside the legacy server.

The new frontend uses mock chat data; chat changes disappear on reload. Search the chat list in the sidebar or messages in the current
conversation; notifications and profile are visual placeholders.
Opening an empty private conversation does not add it to the chat list. Sent or received messages, requests and
conversation events do; favorites and blocked or reported people remain available in their respective filters.
Run `npm run storybook` and open http://localhost:6006 to explore the prototype screens and extracted components.
Stories use local mock state and do not connect to the backend. New reusable prototype components keep their stories
beside the component; the remaining prototype is being extracted incrementally.
The profile menu offers a mock profile editor and settings. Profile edits are not saved to the account and last only
until reload. Language and chat-activity preferences persist in the browser; sound preferences persist in the browser
when signed out and on the account when signed in. Sounds are off by default and can be previewed in settings.
Chat-activity messages and automatic sounds will apply once live chat is connected.
Profile photos and up to five gallery images are saved immediately as WebP files in the Git-ignored
`apps/web/prototype/local-images` folder. Gallery images retain their aspect ratio within 500×500 pixels; profile
photos use the existing square crop. This development-server storage is shared by local browser sessions, has no
account isolation, and is not included in production builds. Use only images suitable for a shared development folder.
Rooms navigation lives beside Chats in the sidebar heading. Terms of use (`/terms`), Privacy policy (`/privacy`) and
About (`/about`) are linked from the footer. Settings are in the account menu when signed in, or accessed directly from
the header when signed out. Legal text is local sample data.
Room discovery uses `/`; the old `/rooms` URL redirects there. Individual room URLs remain `/rooms/<room-id>`.
Its full-width dark hero includes floating room icons on desktop, with reduced-motion support. Prototype fonts load before the interface renders to avoid layout shifts.
Room section headings and descriptions target WCAG AAA text contrast (7:1); category icons target AA non-text contrast (3:1).
Use the header's Chats toggle to show or hide the sidebar on desktop and mobile.
The composer’s attachment picker uses local example emoji and GIFs; its YouTube field is a visual placeholder.
Choose Log out in the profile menu to sign out and return to the logged-out layout.
Password and configured provider sign-in use the existing backend, including provider registration and staff sign-in.
Account tokens are restored and refreshed using the legacy account storage; passwords are never stored.
Password account creation uses a temporary verified guest connection. The preview guest and simulated chat history
are not real chat sessions and are not transferred to the account.
Logged-out room clicks open a Join room dialog. Live rooms connect with the supplied guest or account identity;
preview room interactions remain simulated. Joined live rooms are restored per tab after reload, using available server history.
The header's Sign in dialog also offers guest entry with just a display name, without selecting a room first.
Logged-out headers show labeled Sign up and Sign in buttons; Sign up opens the registration form directly.
Chat context menus show favorite, notification, block and report icons to the left of their labels, filled when active and outlined otherwise.
Favorite and muted indicators appear below the chat name in the conversation header and sidebar; the notification indicator appears only when notifications are off.
The notification panel groups mock activity by chat, excluding muted and removed chats. Groups with multiple items expand to show activity labels, icons, one-line message previews, read status and timestamps for messages, contact requests, mentions, replies and reactions. Opening a chat or room marks its notifications as read while keeping up to three per private chat and ten per room; dismissing removes an individual notification. Room notifications also expire with their target messages. Blocking and reporting do not create notifications. Notification state is in-memory.
The header bell is filled and displays the total unread notification count (capped at `10+` above ten) when notifications are available; otherwise it is outlined without a badge.
Room rows highlight and appear in the Unread filter only for unread notifications, not ordinary room messages.
Creative includes older-notification examples: open Notifications, expand Casual · Creative, then choose the mention, reply or reaction to jump to its highlighted message. The reaction is shown on the message, and the mention is 300 messages back.
Room history keeps up to 500 local messages and initially renders the latest 50. Notification jumps render 50 around their target; older/newer buttons add up to 50 at a time without moving the reader's position, and Jump to latest returns to the newest 50. This simulates pagination locally, with no server requests.
The prototype composer uses the same Tiptap mention extension and name-resolution helpers as the real chat. In rooms, type `@` to choose someone with the mouse or arrow keys and Enter/Tab; selected mentions are colored tokens while composing and remain highlighted in sent messages. Duplicate names retain their separate identities; sidebars distinguish visible namesakes by age when possible, otherwise by ID. Room messages and mentions use the current room membership for the same disambiguation. No notification or message requests are sent.
Use Reply in a message's action bar to quote its avatar, author and text in a local reply; cancel the quote above the composer if needed. The Creative reply notification demonstrates a message quoting an earlier message.
The prototype reuses the real chat's emoji picker, GIPHY search and YouTube previews and player. GIFs require the public GIPHY key in the generated `apps/web/.env`; run `npm run env:generate` after changing the root `.env`, then restart the prototype or Storybook. GIF searches and media requests go to GIPHY; YouTube thumbnails and playback contact YouTube. Messages remain local.

The single editable configuration is the ignored root `.env` (see [`.env.example`](.env.example)). On an existing
checkout, `npm run env:generate` imports the old service files the first time, then regenerates them. On a new checkout,
`npm run setup` creates it from the example. Edit the root `.env` and run `npm run env:generate` after changes; generated
files are overwritten. Local and production settings have separate prefixes, with shared photo settings per environment
and one shared `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` pair for both initial admin accounts.
Conflicting existing photo settings stop migration without changing files. `npm install` is needed before running
`env:generate` directly. Import reads files on this computer only: secrets that exist only on the server must be added
to the root `.env` separately if needed. Values must be single-line and representable safely across dotenv and Docker
Compose: a value containing an apostrophe cannot also contain a double quote, backslash or dollar sign. The generator
reports the setting name rather than silently changing such a value.

The private SSH key remains a separate file, not an env value. Optional `DEPLOY_HOST`, `DEPLOY_USER` and
`DEPLOY_SSH_KEY_FILE` select how production scripts connect. Generating files never changes the live server;
`npm run env:push` separately updates the production chat server only, as described in the runbook. Do not copy production
secrets to an untrusted computer or put them in the web build.

`npm run setup` is for local development only. It creates the `.env` files with generated secrets, starts Postgres and
Redis, and seeds the first super-admin (`SEED_ADMIN_EMAIL`/`SEED_ADMIN_PASSWORD` in `apps/admin/.env`), the sample rooms
and the chat-server's API key. If the shared seed credentials are blank, setup fills them with a local email and a
random password in the root `.env`. Changing the seed credentials later does **not** change an existing admin account.
When importing conflicting old local/production credentials, set the shared values explicitly before generating.
It can be run again: it keeps what is already filled in. If the database already has the
chat-server's account but the key is missing from `apps/chat-server/.env`, reset the local database with
`docker compose down -v` and run it again. Checks: `npm run format:check`, `lint`, `typecheck`,
`test:chat-server`, `test:web` and `test:web:e2e`. CI runs the same.

### Local Commit And Push Checks

`npm install` installs the repository's Husky hooks automatically. For an existing installation, run `npm run prepare` once.

- Committing formats staged files with Prettier and runs ESLint with auto-fix on staged web/chat-server/admin code only. lint-staged preserves unstaged edits in partially staged files. No repo-wide lint, typechecks, unit tests, builds or E2E tests run automatically, even for dependency or configuration changes.
- Pushing does not run local checks. GitHub Actions runs the full pipeline.
- For an explicit full local check, run `npm run check` (or `npm run check:push`). Allow several minutes. Redis and the seeded admin must already be running locally (`npm start`); Playwright starts its own isolated chat/web servers. Redis-backed server tests default to database 9. E2E uses database 1 and never rewrites local env files.
- Run `npm run check` to run the full checks manually on the working tree, `npm run check:commit` for staged-file checks, or append `-- --dry-run` to list the planned commands without running them. Run `npm run test:checks` to test the runner itself.
- Formatting and fixable lint issues are repaired automatically on commit; remaining lint errors block the commit. Type, build and test failures are caught by CI or an explicit manual check.

CI remains authoritative: these hooks do not reproduce the Linux/Node 24 environment, Docker image builds, database migration checks or database-backed admin integration tests. Hooks are local and can be bypassed with Git's `--no-verify`; bypassing does not disable CI.

## How it is hosted

Roughly $0 a month, on one small machine:

| Part                                       | Where                                                                                        |
| ------------------------------------------ | -------------------------------------------------------------------------------------------- |
| Web                                        | Cloudflare Pages, `https://winkly.pages.dev`, built from `main` by Cloudflare itself         |
| Chat-server, admin, Postgres, Redis, Caddy | One Oracle Cloud Always Free ARM machine, Docker Compose (`docker-compose.prod.yml`)         |
| API and admin addresses                    | DuckDNS names `winkly-api.duckdns.org` and `winkly.duckdns.org`; Caddy gets the certificates |
| Backups                                    | Nightly `pg_dump` to Cloudflare R2 (`chatter-backups`)                                       |
| Uptime                                     | UptimeRobot: the web, `/health` on the API, `/admin/login` on the admin                      |

A push to `main` that passes CI is deployed: `.github/workflows/deploy.yml` builds ARM images, pushes them to GHCR and
restarts the stack over SSH. The settings (`deploy/*.env`, never committed) live on the machine, the secrets in the
owner's password manager. How to restart, roll back, rotate a secret, restore and rebuild is in
[deploy/runbook.md](deploy/runbook.md) and [deploy/restore.md](deploy/restore.md).

Things to know:

- Run **one** chat-server instance. The connection cap, room capacity lock and rate limits are per process.
- The chat-server copies rooms and bans from the admin every 30 seconds and keeps the last copy in Redis. If the admin is
  down, chat keeps working; moderator sign-in and changes to rooms or bans do not.
- The web's Content-Security-Policy is in `apps/web/nginx.conf.template`. Cloudflare Pages gets the same policy as a
  `_headers` file written at build time (`apps/web/scripts/pagesHeaders.mjs`); a test fails if the two differ.
- `VITE_CHAT_SERVER_URL` and `VITE_GIPHY_API_KEY` are baked into the web build (Pages settings). Change them, then redeploy.
- The admin migrates its database when it starts (`prodMigrations`). Change a collection, add a migration
  (`npm run migrate:create --workspace apps/admin -- <name>`); CI fails if one is missing. Production never pushes schema
  changes by itself, so do not run the seed in dev mode against it.
- Seeding a new, empty database: configure the first super-admin's email and password in the root `.env` and generate
  `deploy/seed.env`, then `bash deploy/seed.sh` on the server. It also makes the chat-server's API key and writes it to
  `chat-server.env`. Existing accounts are not replaced. Only the one-off
  `admin-tools` service reads it.
- Postgres 16 is pinned. A newer major version needs a dump and restore ([deploy/restore.md](deploy/restore.md)).
- Dependabot opens monthly update PRs and skips major versions; those are done by hand.

### Development progress

[progress.md](progress.md) is the development checklist; git contains the change history. There are no public
roadmap/version pages or CMS publishing workflow for development updates.

About-page text lives in the web locale catalogs. Terms and privacy are published CMS content, not Markdown:
changing their seed files does not replace existing database content. The reviewed publication workflow, including
local/live preflight, backups and a substantive terms-version change, is in [deploy/runbook.md](deploy/runbook.md#terms-and-privacy).

The retirement migration preserves existing CMS roadmap and release data in the `retired_website` database schema,
outside the active Payload collections. Its rollback restores the content tables. Historical migrations are retained
so existing and new databases can follow the same migration sequence.

### Decisions

- **No domain.** The web is on `*.pages.dev`, the API and admin on DuckDNS, in `CADDY_MODE=direct` with
  `TRUST_PROXY_HOPS=1`. Cloudflare can only sit in front of a name in a zone you own. The day a domain is bought: add it
  to Cloudflare, point `API_HOST` and `ADMIN_HOST` at subdomains, set `CADDY_MODE=cloudflare` and `TRUST_PROXY_HOPS=2`,
  and test that a forged `X-Forwarded-For` has no effect.
- **Oracle Always Free** for the machine. It can be refused or reclaimed; the fallback is a small VPS (about EUR 4 a
  month), and `deploy/server-setup.sh` prepares any Ubuntu machine. Nothing is tied to Oracle.
- **The admin runs on the same machine** as the chat-server. Vercel Hobby forbids commercial use, and the chat-server
  needs the admin for moderator sign-in anyway.
- **Not Render or Koyeb free tiers** for the chat-server: they sleep when idle, which drops every connection.

### When it outgrows free

Up to a few hundred people at once fits the machine. Past that, in order: a bigger machine (EUR 5-15), a managed
Postgres, Redis moved off the machine, then more chat-server instances behind a load balancer once the per-process
limits are in Redis. Rough cost: 15-50 USD a month at launch scale, 400-1,000 USD around 100k monthly users (an estimate,
check the providers' prices).

### Where things are

- Oracle machine `chatter` (Frankfurt, Ubuntu 24.04, ARM). Admin login `~/.ssh/chatter_oracle` as `ubuntu`; the stack runs
  as the `deploy` user (`~/.ssh/chatter_deploy`) in `/opt/chatter`. The public IP is ephemeral: if it changes, update both
  DuckDNS names.
- GitHub Actions: variables `DEPLOY_HOST` and `DEPLOY_USER`, secrets `DEPLOY_SSH_KEY` (a CI-only key) and
  `DEPLOY_KNOWN_HOSTS`.
- R2 token `chatter-backups-vm` (that bucket only). Because of that, `deploy/backup.env` sets
  `RCLONE_CONFIG_R2_NO_CHECK_BUCKET=true`.
