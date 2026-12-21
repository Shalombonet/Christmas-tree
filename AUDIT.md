# A Wish Tree checklist audit

Updated: 21 December 2026

Status reflects this working tree. "Done, untested" means implemented but not verified end to end in this pass. "Not done" means a requested requirement is still missing.

| Item | Status | Known problems |
| --- | --- | --- |
| 1. Family and personal trees | done, untested | Family is the default. Personal message text is creator-only. |
| 2. Text messages wait until Christmas | done, untested | The send endpoint always stores messages as waiting; no open-now option is exposed. |
| 3. Family PIN and personal privacy | done, untested | PIN access and owner access are enforced by the API. |
| 4. Locked responses omit names and text | done, untested | API tests cover omission; browser/network bundle checks have not been rerun after the latest edits. |
| 5. Pre-Christmas count only | done, untested | Verify rendered visitor-facing UI at all viewports. |
| 6. Self-hosted fonts | done, untested | Gloock, Newsreader and Reenie Beanie are self-hosted/preloaded. No Google font imports found. |
| 7. Production configuration | done, untested | Five environment values are required at production startup and documented in `.env.example`; real operator values are missing. |
| 8. Layout, heading, countdown, wizard | not done | Existing visual work is present, but continuous-band and non-overlap conditions need fresh browser review. |
| 9. Bounded message pile and seed script | done, untested | API seed command is development-only. Need current screenshots for 5, 24 and 80 messages. |
| 10. Hide unfinished controls | not done | Legacy UI/API fields remain for some hidden settings; complete destination and copy scan is needed. |
| 11. Missing trees | done, untested | Remembered trees are cleared and the landing notice uses the requested one-line wording; themed stranger not-found behavior still needs a fresh browser check. |
| 12. Remembered trees and switcher | done, untested | Includes bot guard, owner-first return, tree switcher and `?home=1`; behavior after deleted-tree redirects needs browser check. |
| 13. Three-step wizard | not done | Draft persistence and looks exist. Step 3 copy and action flow are present, but each look is not a distinct silhouette and exact step presentation is unverified. |
| 14. Plant directly into tree | done, untested | No ready screen in the current wizard. |
| 15. First-visit invite bar | not done | Public link is separated from the owner key, but exact copy labels, native sharing and reminder action need completion and browser check. |
| 16. Owner menu | not done | Private link copy/WhatsApp and PIN controls exist. “Remind the family” is missing; some wording differs. |
| 17. Lost-link reminder | not done | Reminder exists, but persistence/once-only and Dec 24 behavior are not fully implemented. |
| 18. Product copy and COPY.md | not done | COPY.md is a change log, not the required screen-by-screen string inventory. Some legacy wording/encoding remains. |
| 19. Footer, help and legal pages | not done | Footer/help and legal pages exist; full exact FAQ, word count and legal truth review remain. |
| 20. Message form | not done | Character counter, idea prompts, ornament and colour controls were added. A mini envelope preview and post-send “Leave another” state are missing. |
| 21. Unguessable URL, noindex and lookup limit | done, untested | New URLs are random code-only. Legacy names resolve by alias. Robots and headers exist; rate limiting is in-memory and resets on restart. |
| 22. PIN generation and encryption | done, untested | Generated PIN, HMAC, AES-GCM and owner-only endpoint are implemented. |
| 23. Christmas PIN screen and owner card | not done | Basic PIN entry works. Four separate digit boxes, paste/auto-advance, owner day card and one-off reminder are missing. |
| 24. Unboxing | not done | One-at-a-time navigation and read-all exist. Envelope opening animation/state and after-Christmas thank-you state are missing. |
| 25. PIN brute-force controls | done, untested | Per-IP and per-tree locks are implemented. Current browser proof is not rerun. |
| 26. Message API access and reports | not done | Access gating and removal exist. Reporting is a mailto route, not an in-app report flow; deletion timing differs from the requested after-unlock rule. |
| 27. Need-an-idea prompts | done, untested | Eight prompts cycle and append without replacing typed text. |
| 28. Remind the family | not done | Owner reminder link and Dec 24 nudge are missing. |
| 29. Sound toggle | not done | No sound toggle or synthesized sound implementation. |
| 30. Hearts | not done | No heart endpoint, storage or UI. |
| 31. Unlock date CLI | done, untested | Script and npm command exist; current API tests include it. |
| 32. Requested API/Chromium matrix | not done | API suite last passed 19/19 before the latest UI edits. Full requested Playwright cases and screenshot set are not currently proven. |
| 33. README and audit status | done, untested | Audit now lists all 34 numbered requirements; recheck README for any stale claims. |
| 34. Windows deployment package | not done | Fly steps exist. Automated daily backup scheduling and live restore/deploy checks are absent; nothing is deployed. |

## Verification recorded this pass

- `npm test`: 19 passed after switching production support configuration to WhatsApp only.
- `npm run build`: passed after the landing-page Unicode repair and WhatsApp-only changes.
- `npm run smoke:production`: passed title, social metadata, absolute image and production clock checks.
- Focused Chromium journeys: PIN entry passed 1/1; the current plant/invite/message journey passed 1/1, including a rendered landing-page mojibake regression check.
- Full Chromium suite: not completed. Some older `launch-round` cases still assert removed wizard and message wording and need updating before a full-suite result can be reported.

## Needs your input

- Operator name
- WhatsApp number
- Backup retention period
- Confirmation of the backup schedule and storage location

No deployment has been performed. This audit does not mark the project launch-ready.
