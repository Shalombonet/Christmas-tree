# A Wish Tree launch audit

**Updated:** 20 December 2026

## Feature-freeze status

| Item | Status | Proof | Known problem |
| --- | --- | --- | --- |
| 1. Fonts | done, browser-verified | `browser-tests/launch-round.spec.js`, test `self-hosted fonts load in wizard, form, buttons and legal page`; `test-results/screenshots/fonts-wizard.png`, `fonts-message-form.png`, `fonts-privacy.png` | No Google Fonts requests observed. All woff2 responses were same-origin HTTP 200. |
| 2. Configuration and legal pages | done, browser-verified | `.env.example`; `.env` has fake local test values; legal screenshots `help-footer-390x844.png`, `privacy-footer-390x844.png`, `terms-footer-390x844.png`; startup error `test-results/prod-missing-config.txt` | Replace local values with truthful Fly secrets before deployment. |
| 3. Footer and help | done, browser-verified | `src/SiteFooter.jsx`, `public/help/index.html`; screenshots `help-footer-{390x844,1440x900}.png` | No local browser issue found. |
| 4. Pile cap | done, browser-verified | Test `five, twenty-four, and eighty messages keep a bounded non-overlapping pile at every viewport`; screenshots for 5/24/80 at 390x844 and 1440x900; dev seed is tested in `test/server.test.js` | The seed command refuses to run with `NODE_ENV=production`. |
| 5. Hide unfinished controls | done, browser-verified | `test/server.test.js` forces link access; Playwright checks visitor and owner controls. Full destination inventory is below. | Advanced and invite-only controls are absent; link is the only server-supported contribution mode. |
| 6. Missing trees | done, browser-verified | Test `deleted remembered trees recover home; mistyped links show a themed not-found page`; `missing-remembered-tree.png`, `mistyped-tree.png` | None found locally. |
| 7. Visual fixes | done, browser-verified | `landing-{390x844,1440x900}.png`, `wizard-step2-{390x844,1440x900}.png`, `tree-page-{390x844,1440x900}.png`; headline bounds and title metadata assertions | Screenshots were visually reviewed locally. |
| 8. Unlock script | done, browser-verified | Browser test `tree:set-unlock CLI, family unboxing, sealed-response omission, and owner removal work` runs `scripts/set-unlock.js` on its local family tree, confirms the before-midnight lock and after-midnight visitor unboxing; API regression test `tree:set-unlock updates one tree; sealed family message stays private then opens` | No live Fly tree exists yet. |
| 9. Browser tests | done, browser-verified | Chromium suite: 11 passed. Individual test mapping is below. | Production host has not been provisioned. |
| 10. Final checks | done, browser-verified | Exact command summaries below | No live production domain exists yet. |

## Browser test results

All tests below passed in real Chromium through Playwright.

| Request | Result | Playwright test |
| --- | --- | --- |
| 9a. Family plant, named and anonymous messages, leave/return/reload/server restart | pass | `plant a tree and saved messages remain after leaving, returning, and reloading`; `named and anonymous messages survive leaving, return, and an API server restart` |
| 9b. Personal visitor cannot read; owner private link can after unlock | pass | `personal-tree visitors cannot read messages after unlock; owner private link can unbox` |
| 9c. Owner removal visible to everyone | pass | `family unboxing, sealed-response omission, and owner removal work` |
| 9d. Lagos midnight, open/next/previous/progress/read all | pass | `family unboxing, sealed-response omission, and owner removal work` |
| 9e. Production rejects test-clock override | pass | `production server rejects the test-clock override endpoint` |
| 9f. Remembered root redirect, two-tree switcher, `?home=1` | pass | `plant a tree and saved messages remain after leaving, returning, and reloading`; `remembered tree switcher and explicit home route work` |
| 9g. Sealed text absent from API/network, HTML, page body and JS | pass | `family unboxing, sealed-response omission, and owner removal work` |
| 9h. Console errors, overlap and horizontal overflow | pass | `five, twenty-four, and eighty messages keep a bounded non-overlapping pile at every viewport`; viewports 390x844, 768x1024, 1440x900 and 1920x1080 |

The font proof test cache-busts self-hosted font requests so the recorded responses are HTTP 200 and asserts no request to `fonts.googleapis.com` or `fonts.gstatic.com`. Responsive screenshots and missing-tree screenshots are saved under `test-results/screenshots/`.

## Interactive control destination inventory

### Landing page

- Brand link reloads `/`; `The little ritual` jumps to `#how`; `The magic` jumps to `#magic`. Header, hero and final create buttons, plus `Make one for us`, open the creation wizard.
- `I have a tree link` opens the tree-link entry dialog; submitting a valid tree URL navigates to that tree.
- Footer `Questions or help?` goes to `/help`; `Chat on WhatsApp` opens the configured `wa.me` link; `Privacy` goes to `/privacy.html`; `Terms` goes to `/terms.html`; the contact email opens a `mailto:` link.

### Wizard

- Close button and step-zero `Close` dismiss the wizard; `Back` returns one step.
- Family/group and personal radio options set the tree kind.
- The five look buttons set the selected style in place.
- `Next step` advances to the next wizard step; `Plant our tree` creates the tree and opens the ready step.
- `Copy private owner link` copies the owner URL; `Send to myself on WhatsApp` opens a `wa.me` share URL; `Enter your tree` navigates to the planted tree.

### Tree page as visitor

- The A Wish Tree brand opens `My trees`; a remembered tree button opens that tree; `Forget` removes it from this device; `Plant a new tree` opens the wizard; `Visit a tree by link` opens the link-entry dialog.
- Header `Invite your people` and tree action `Invite people` open the share dialog.
- `Leave a message` opens the message form; `Send` saves the message; close dismisses the form.
- `Read the wishes` shows the complete message list; `Back to tree` returns to the tree.
- Envelope buttons show their message after unlock; a sealed envelope before unlock displays the opening notice.
- `+N more` opens the full message list.
- Visitors do not see `Change the lights`, tree deletion or message-removal controls.

### Tree page as owner

- Owner sees the visitor controls plus `Change the lights` and `Tree keeper settings`; both open the decoration/settings dialog, and `Save the little changes` applies its values.
- `Delete this tree` opens the delete confirmation; confirming removes the tree and returns home.
- Each message card's remove control deletes that message for everyone.
- Unboxing `Close` dismisses the viewer; `Previous` and `Next` change the message; `Read all messages` displays the full list.
- Share-dialog `Copy` copies the tree URL; `Share an invitation` invokes the native share action or copies the invitation; `Copy the whole invitation` copies its text; `Send with WhatsApp` opens the `wa.me` link.

### Help, privacy and terms

- Help `Back to the tree` goes to `/?home=1`.
- `Report a message by email` opens a `mailto:` link to `CONTACT_EMAIL`.
- Every footer `Questions or help?` goes to `/help`; `Chat on WhatsApp` opens the configured `wa.me` link; `Privacy` and `Terms` open their respective legal pages; visible contact email opens `mailto:`.
- Legal-page `Back to A Wish Tree` returns to `/?home=1`.

## Final command summaries

- `npm test`: 16 tests, 16 passed, 0 failed.
- `npm run build`: passed; Vite transformed 1,586 modules and wrote the production bundle.
- `npm run smoke:production`: `Production title, Open Graph and Twitter titles, absolute image, and disabled production clock verified.`
- `npm run test:browser`: 11 passed (1.0m).

## Configuration and deployment status

`.env.example` documents all four required production variables. Local `.env` values are fake examples. The startup failure output for a missing variable is in `test-results/prod-missing-config.txt`. The Windows Fly install, app, volume, secrets, migration, one-machine and daily backup instructions are in `README.md`.

No Fly app was created and nothing was deployed. The restore script has been tested against a temporary SQLite database; Fly's snapshot restore remains untested until a Fly app and volume exist. Replace fake values with real operator details before deployment.
