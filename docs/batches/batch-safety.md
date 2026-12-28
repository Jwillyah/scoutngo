BATCH SAFETY · before anyone else gets the link (28 Dec)

Two jobs: stop the planner's AI call from billing the owner's key for strangers, and audit the repo before it goes open source. Feature freeze still on. Don't ask, log decisions.

STANDING RULES
- Never read ~/Desktop/ScountNGo/ScoutNGo.rtf.
- Never print a secret's value in a report, a log, a commit or a test. Report only file, commit and type ("Anthropic key in commit abc123, file X").
- Never put the owner's name, email or personal info in any header, URL, body or file. Identify as "ScoutNGo (+https://github.com/Jwillyah/scoutngo)".
- Don't rewrite git history or force-push in this batch. Findings go in the report; the owner decides.

1 · Bring your own key (the DropN'Queue pattern)
- Today the AI call (Suggest Positions / the plan's one-line text) goes through the serverless pass-through with the owner's Anthropic key, and anyone with the URL can call it.
- Default: the user pastes their own Anthropic key in Settings. It's stored on the phone only and sent from the browser straight to the Anthropic API with the opt-in browser header. It never touches our function.
- Shared key fallback (for testers): off by default, metered.
  - The function accepts only requests from scoutngo.com origins.
  - Per-device and global daily caps. When the cap is hit, the function answers "Daily limit reached, add your own key in Settings". A hard monthly spend cap is set in the Anthropic console (owner action, list it in the report).
  - Logs nothing about the request (no IP, no body, no spot); only a counter.
- With no key and the fallback off, everything still works except the one-line AI text. The plan, positions and numbers are all code (model proposes, code computes), so nothing breaks.
- Settings copy: "Your key stays on this phone. It's sent only to Anthropic, never to us."
- Tests: no key → plan still renders, AI line hidden; own key → request goes to api.anthropic.com, not our function; fallback over cap → the limit message.

2 · Repo audit before open source
- Secrets ever committed: run gitleaks (or trufflehog) over the full history, all branches. List each hit by commit, file and type only.
- Personal info in history: grep all history for every word in docs/private/denylist.txt, plus emails, phone numbers, street addresses and GPS coordinates finer than 2 decimals. Include commit messages and author fields.
- Local paths: any /Users/<name>/ or /private/tmp/claude-<n>/ paths committed anywhere (docs, reports, patches, scripts).
- .gitignore held: confirm docs/private/, compare-input/, jwilly-kit.json, the traffic-cam contact sheet and any .env files were never committed in any revision.
- DJI or phone photos with GPS EXIF: none committed.
- Public folders (public/record/ and the landing page): no personal info, no house numbers.
- Write the results to docs/private/repo-audit-2026-12.md (gitignored) with a one-line summary per check: clean / found N.
- If anything is found, propose the fix (for example git filter-repo commands, or key rotation) in that file, but don't run it.

3 · Licence placeholder
- Add LICENSE-PENDING.md at the root: "Licence decision pending (AGPL + commercial under consideration). Don't reuse this code until a LICENSE file is added." Don't pick a licence.

PROOF: tsc -b, oxlint --deny-warnings, npm test, the speed and offline audits. A screenshot of Settings with the key field, 390×844.
RULES: one gate, watchdog 60 min, wait if load is over 6, hard stop 3 h. Push. Keep caffeinate running.
REPORT (under 10 lines): BYOK landed / parked, the cap numbers chosen, per audit check clean / found N, owner actions needed.
