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

Copy `.env.example` to `.env` and set:

| Variable | Purpose |
| --- | --- |
| `PORT` | HTTP port. Defaults to 3001. |
| `DB_PATH` | SQLite file path. On a persistent host, point this to the mounted durable volume. |
| `NODE_ENV` | Set `production` to serve `dist/` with production headers and caching. |
| `PUBLIC_ORIGIN` | Canonical HTTPS origin used for tree Open Graph and sitemap links. |
| `OPERATOR_NAME` | Operator name displayed on legal pages. |
| `OPERATOR_ADDRESS` | Optional operator address on legal pages. |
| `BACKUP_RETENTION_DAYS` | Number of days backup copies are retained, shown on the privacy page. |
| `CONTACT_EMAIL` | Required production contact address for legal pages and footer. |
| `WHATSAPP_NUMBER` | Required production international number for the footer `wa.me` link. Store digits only, including country code. |

Tree creation defaults to December 25 of the current year and `Africa/Lagos`. The server stores the unlock date and compares it with the current date in that timezone; the browser clock does not decide whether a sealed message is open. The creation flow currently offers a family or personal tree and five appearance presets. Production startup stops with the names of any missing `OPERATOR_NAME`, `CONTACT_EMAIL`, `WHATSAPP_NUMBER`, or `BACKUP_RETENTION_DAYS` values.

## Owner and invitation access

Creating a tree returns a random 256-bit owner key. The browser keeps it in local storage for that tree and sends it to owner-only API routes. It remembers tree slugs on the current device and returns to a sole remembered tree when the bare root URL is opened; `/?home=1` opens the landing page directly. Contributors do not create accounts. Anyone with a tree link can contribute. Treat the owner link as private and use HTTPS in production. There is no account recovery or owner transfer yet.

## Database and backups

SQLite migrations create and update the schema at server startup. They add indexes for tree slugs, tree wish timelines, and visitor lookups. Run `npm run backup -- .\wish-tree-backup.sqlite` to use SQLite's online backup API while the server is running. Keep manual backups off the application volume. The tested Windows restore command is `npm run restore -- .\wish-tree-backup.sqlite`; stop the server first, then run `npm run migrate` before restarting. The restore script checks backup integrity before replacing the configured database.

## Deployment: Fly.io with a persistent volume

This stack uses SQLite, so a single Fly Machine with a mounted volume is a straightforward first deployment. Fly Volumes persist local disk but are attached to one Machine, are not replicated automatically, and can be unavailable during host failures or deploys. This setup is suitable for a small first launch; it is not a highly available multi-region database. See [Fly Volumes](https://fly.io/docs/volumes/) and [Fly's Node.js hosting guide](https://fly.io/learn/what-is-the-best-nodejs-hosting/).

1. In PowerShell, install Fly's CLI with `iwr https://fly.io/install.ps1 -useb | iex`, then sign in with `fly auth login`. Create an app with `fly apps create --generate-name` and put the returned app name in `fly.toml`.
2. Replace `replace-with-your-unique-app-name` in `fly.toml` with that name. Change `primary_region` from `lhr` if another region suits your visitors. The included Dockerfile installs native build tools, builds the frontend, and starts Express on port 8080.
3. Create a persistent volume in the same region: `fly volumes create wish_tree_data -a your-app-name -r lhr --size 1 --snapshot-retention 5` (change `lhr` if you changed the configured region). Confirm `fly.toml` mounts it at `/data` and sets `DB_PATH=/data/wish-tree.sqlite`.
4. Set the real operator details as Fly secrets: `fly secrets set -a your-app-name PUBLIC_ORIGIN=https://your-app-name.fly.dev OPERATOR_NAME="Your operator name" CONTACT_EMAIL=you@example.com WHATSAPP_NUMBER=2348012345678 BACKUP_RETENTION_DAYS=5`.
5. Deploy with `fly deploy -a your-app-name`, then run migrations on the live machine with `fly ssh console -a your-app-name -C "npm run migrate"`. Keep one machine running with `fly scale count 1 -a your-app-name`; verify with `fly status -a your-app-name` and `fly checks list -a your-app-name`. The included service config disables auto-stop and sets `min_machines_running = 1`.
6. Fly provides HTTPS for the `fly.dev` hostname. For your own domain, add it with `fly certs add -a your-app-name yourdomain.com`, follow `fly certs setup` for DNS ownership records, and set `PUBLIC_ORIGIN` to the custom HTTPS URL. Fly's [custom domain guide](https://docs.fly.io/networking/custom-domain/) has the current DNS steps.
7. Verify `https://your-app-name.fly.dev/api/health`, create a test tree, and verify a shared tree link and its Open Graph title. Take a database backup before any restore or volume change.

Daily off-volume backup from PowerShell: `fly ssh console -a your-app-name -C "npm run backup -- /data/wish-tree-backup.sqlite"` followed by `fly ssh sftp get -a your-app-name /data/wish-tree-backup.sqlite .\wish-tree-backup.sqlite`. Store the downloaded file somewhere off Fly. Check provider snapshots with `fly volumes list -a your-app-name` and `fly volumes snapshots list <volume-id> -a your-app-name`; snapshots are daily and may be almost a day behind.

Restore from a Fly volume snapshot: stop the machine, list snapshots with `fly volumes snapshots list <volume-id> -a your-app-name`, create a replacement volume from a chosen snapshot with `fly volumes create wish_tree_data --snapshot-id <snapshot-id> --size 1 --region lhr -a your-app-name`, then attach it to the app's machine at `/data` before starting the machine. Keep the old volume until `/api/health` and a known tree have been checked. The snapshot restore workflow cannot be tested until this app exists on Fly.

To verify an independent backup locally on Windows, stop the local server and run `npm run restore -- .\wish-tree-backup.sqlite`, then `npm run migrate`. `test/server.test.js` runs that restore script against a temporary database and confirms its contents were replaced from the backup. No live Fly restore has been run.

For logs and incident checks, start with `fly logs -a your-unique-app-name` and the `/api/health` check; add an error-monitoring service only after choosing its data-retention and privacy settings. For multiple app Machines or higher availability, move the app data to managed Postgres and add replication-aware migrations before scaling horizontally. The current application is intentionally not configured for multiple SQLite writers/volumes.

## Privacy and content

Visitor counts use a random first-party browser identifier stored in local storage, not an ad tracking SDK. Messages render as text in React. Anonymous messages are stored without a name; sealed text is omitted from visitor API responses until its stored unlock moment. On personal trees, message text is returned only to the owner. Owners can remove messages or delete their tree. See the [help center](/help), [privacy notice](/privacy.html) and [terms](/terms.html).

## Current limitations

Tree owners use secure bearer links stored in that browser; there are no accounts, password recovery, or owner transfer. Sealed messages remain hidden until the saved unlock time, but content itself is not end-to-end encrypted. SQLite on one Fly volume provides a single-machine launch, not multi-region availability; Fly snapshots are provider backups and do not replace off-volume exports for important data. Advanced owner settings and invite-only mode are hidden; link sharing is the only supported mode. Remote Fly deployment and restore are not verified until you create the app.

## Feature-freeze proof status

| Item | Status | Proof |
| --- | --- | --- |
| 1. Fonts | done, browser-verified | `test-results/screenshots/fonts-wizard.png`, `fonts-message-form.png`, `fonts-privacy.png` |
| 2. Configuration and legal pages | done, browser-verified | `.env.example`; `test-results/screenshots/privacy-footer-390x844.png`, `terms-footer-390x844.png`, `help-footer-390x844.png`; startup failure output in `test-results/prod-missing-config.txt` |
| 3. Footer and help | done, browser-verified | `src/SiteFooter.jsx`, `public/help/index.html`, legal footer screenshots |
| 4. Pile cap | done, browser-verified | pile screenshots for counts 5, 24, 80 at 390x844 and 1440x900; dev seed test in `test/server.test.js` |
| 5. Hide unfinished controls | done, browser-verified | visible visitor/owner controls and destinations are listed in `AUDIT.md`; invite and view settings are forced to link access in the API |
| 6. Missing trees | done, browser-verified | `test-results/screenshots/missing-remembered-tree.png`, `mistyped-tree.png` |
| 7. Visual fixes | done, browser-verified | landing, wizard step 2 and tree screenshots at 390x844 and 1440x900 |
| 8. Unlock script | done, browser-verified | local test-tree before/after unlock test in `test/server.test.js` |
| 9. Browser tests | done, browser-verified | 11 Playwright Chromium tests; names and a-h mapping in `AUDIT.md` |
| 10. Final checks | done, browser-verified | `npm test`, `npm run build`, `npm run smoke:production`; summaries in `AUDIT.md` |

See [AUDIT.md](./AUDIT.md) for the complete control inventory, proof mapping and known deployment limits.
