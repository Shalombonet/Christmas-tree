# A Wish Tree

A shared Christmas tree for families and friends. This repository uses React 19, Vite, Express 5 and SQLite (`better-sqlite3`). The server serves both the API and the built client in production, so tree pages and metadata share one origin.

## Run locally

Requires Node.js 20.19+ (or 22.12+) and npm.

```sh
npm install
npm run migrate
npm run dev
```

Open the Vite address printed by the client process (normally `http://localhost:5173`). Express listens on port 3001. SQLite is created at `server/wish-tree.sqlite` unless `DB_PATH` is set. Database migrations run on every server start; `npm run migrate` runs them once and exits.

Run the API tests with `npm test`, the Chromium persistence journey with `npm run test:browser`, a local production Open Graph smoke check with `npm run smoke:production`, and create a production bundle with `npm run build`. Playwright saves viewport screenshots under `test-results/screenshots/` at 390×844, 768×1024, 1440×900 and 1920×1080. Serve the production bundle with `NODE_ENV=production npm start` (PowerShell: `$env:NODE_ENV='production'; npm start`).

## Configuration

Copy `.env.example` to `.env` for local settings. Production startup requires `OPERATOR_NAME`, `CONTACT_EMAIL`, `WHATSAPP_NUMBER`, `BACKUP_RETENTION_DAYS`, `PIN_PEPPER` and `PIN_ENC_KEY`. `PIN_PEPPER` must contain at least 32 random characters. `PIN_ENC_KEY` must encode exactly 32 random bytes as 64 hexadecimal characters or base64. Keep both values in a password manager: losing `PIN_ENC_KEY` prevents the creator from viewing stored family PINs. The WhatsApp number is used only in a `wa.me` URL.

Tree URLs use a random ten-character code. Existing named URLs are kept as aliases and open at the code-only URL. Tree pages are disallowed in `robots.txt`; production adds a no-index directive. Family messages wait until midnight on 25 December in Lagos, then visitors need the creator's four-digit PIN. Personal messages remain readable only by their creator, after they open, using the private link.

## Owner and family access

The creator's private key is stored in the browser and in the URL fragment when they copy their private link. The server removes the fragment from the address bar after reading it. Keep the private link safe; there are no accounts, recovery or owner transfer. Family visitors can leave messages from the ordinary tree link. After Christmas, a correct PIN grants access with a tree-scoped HTTP-only cookie until 10 January. Changing the PIN revokes previous access cookies. Personal tree visitors can leave messages but cannot read them.
## Database and backups

SQLite migrations create and update the schema at server startup. They add indexes for tree slugs, tree wish timelines, and visitor lookups. Run `npm run backup -- .\wish-tree-backup.sqlite` to use SQLite's online backup API while the server is running. Keep manual backups off the application volume. The tested Windows restore command is `npm run restore -- .\wish-tree-backup.sqlite`; stop the server first, then run `npm run migrate` before restarting. The restore script checks backup integrity before replacing the configured database.

## Deployment: Fly.io with a persistent volume

This stack uses SQLite, so a single Fly Machine with a mounted volume is a straightforward first deployment. Fly Volumes persist local disk but are attached to one Machine, are not replicated automatically, and can be unavailable during host failures or deploys. This setup is suitable for a small first launch; it is not a highly available multi-region database. See [Fly Volumes](https://fly.io/docs/volumes/) and [Fly's Node.js hosting guide](https://fly.io/learn/what-is-the-best-nodejs-hosting/).

1. In PowerShell, install Fly's CLI with `iwr https://fly.io/install.ps1 -useb | iex`, then sign in with `fly auth login`. Create an app with `fly apps create --generate-name` and put the returned app name in `fly.toml`.
2. Replace `replace-with-your-unique-app-name` in `fly.toml` with that name. Change `primary_region` from `lhr` if another region suits your visitors. The included Dockerfile installs native build tools, builds the frontend, and starts Express on port 8080.
3. Create a persistent volume in the same region: `fly volumes create wish_tree_data -a your-app-name -r lhr --size 1 --snapshot-retention 5` (change `lhr` if you changed the configured region). Confirm `fly.toml` mounts it at `/data` and sets `DB_PATH=/data/wish-tree.sqlite`.
4. Generate the PIN secrets in PowerShell with Node's cryptographic random generator: `$pinPepper = node -p "require('node:crypto').randomBytes(32).toString('base64url')"` and `$pinEncKey = node -p "require('node:crypto').randomBytes(32).toString('hex')"`. Save both values in a password manager before continuing. Set the required values as Fly secrets: `fly secrets set -a your-app-name PUBLIC_ORIGIN=https://your-app-name.fly.dev OPERATOR_NAME="Your operator name" CONTACT_EMAIL=you@example.com WHATSAPP_NUMBER=2348012345678 BACKUP_RETENTION_DAYS=5 PIN_PEPPER=$pinPepper PIN_ENC_KEY=$pinEncKey`.
5. Deploy with `fly deploy -a your-app-name`, then run migrations on the live machine with `fly ssh console -a your-app-name -C "npm run migrate"`. Keep one machine running with `fly scale count 1 -a your-app-name`; verify with `fly status -a your-app-name` and `fly checks list -a your-app-name`. The included service config disables auto-stop and sets `min_machines_running = 1`.
6. Fly provides HTTPS for the `fly.dev` hostname. For your own domain, add it with `fly certs add -a your-app-name yourdomain.com`, follow `fly certs setup` for DNS ownership records, and set `PUBLIC_ORIGIN` to the custom HTTPS URL. Fly's [custom domain guide](https://docs.fly.io/networking/custom-domain/) has the current DNS steps.
7. Verify `https://your-app-name.fly.dev/api/health`, create a test tree, and verify a shared tree link and its Open Graph title. Take a database backup before any restore or volume change.

Daily off-volume backup from PowerShell: `fly ssh console -a your-app-name -C "npm run backup -- /data/wish-tree-backup.sqlite"` followed by `fly ssh sftp get -a your-app-name /data/wish-tree-backup.sqlite .\wish-tree-backup.sqlite`. Store the downloaded file somewhere off Fly. Check provider snapshots with `fly volumes list -a your-app-name` and `fly volumes snapshots list <volume-id> -a your-app-name`; snapshots are daily and may be almost a day behind.

Restore from a Fly volume snapshot: stop the machine, list snapshots with `fly volumes snapshots list <volume-id> -a your-app-name`, create a replacement volume from a chosen snapshot with `fly volumes create wish_tree_data --snapshot-id <snapshot-id> --size 1 --region lhr -a your-app-name`, then attach it to the app's machine at `/data` before starting the machine. Keep the old volume until `/api/health` and a known tree have been checked. The snapshot restore workflow cannot be tested until this app exists on Fly.

To verify an independent backup locally on Windows, stop the local server and run `npm run restore -- .\wish-tree-backup.sqlite`, then `npm run migrate`. `test/server.test.js` runs that restore script against a temporary database and confirms its contents were replaced from the backup. No live Fly restore has been run.

For logs and incident checks, start with `fly logs -a your-unique-app-name` and the `/api/health` check; add an error-monitoring service only after choosing its data-retention and privacy settings. For multiple app Machines or higher availability, move the app data to managed Postgres and add replication-aware migrations before scaling horizontally. The current application is intentionally not configured for multiple SQLite writers/volumes.

## Privacy and content

Visitor counts use a random first-party browser identifier stored in local storage, not an advertising tracker. Messages render as text in React. Anonymous messages are stored without a name. Before Christmas, message text and names are omitted from visitor API responses. After Christmas, family visitors need the PIN; personal messages are returned only to the creator after opening. See the [help center](/help), [privacy notice](/privacy.html) and [terms](/terms.html).

## Current limitations

This is not yet launch-ready. The family PIN is a shared four-digit code, not a member account; anyone who has both the tree link and PIN can read family messages. There is no automatic off-site backup job. The app does not provide message reactions, sound, starter ideas, or family reminders. A full Chromium review of every checklist flow and production deployment have not been completed. See [AUDIT.md](./AUDIT.md) for item-by-item status and known gaps.
