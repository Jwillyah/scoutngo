# BATCH SAFETY, decisions (28 Dec 2026)

Logged instead of asked (the batch: "Don't ask, log decisions"). The run also
carried the parked POLISH-3b patches and a PLAN v2 PROOF edit; those decisions
are here too.

## Before the batch

- POLISH-3b 5+6 and 7 (docs/patches/polish3b-56.patch, polish3b-7.patch) were
  gated as one commit, both messages in it: the brief said one gate, and the
  hook gates every commit. The gate refused on a11y, speed and android
  (docs/patches/polish3b-gate-2026-12-28.md). They went back to parked, not to
  a second gate: the brief gave the step one gate, and the speed refusal needs a
  real cut from the boot chunk (the ratchet is never raised), not a tweak.
- PLAN v2's PROOF: the line-up line now carries the real pier (864 ft, 263.4 m,
  bearing 81.7°, beach 534 ft back; measurements/2026-12-27-vb-pier.md) and the
  five real-pier rows the replay prints (tests/pierLineupReplay.test.ts:
  260 ft S, 210 ft S, base, base, 220 ft N). It went in the same docs-only
  commit as this batch file, to spend one gate on docs, not two.

## §1 Bring your own key

- The brief's premise does not hold today. "The AI call goes through the
  serverless pass-through with the owner's key": the three model endpoints
  (api/generate.ts, parse.ts, event.ts) were deleted in 957dff5 on 25 Oct, and
  Suggest positions has been arithmetic (src/core/suggest.ts) since. The one
  model call left is the call sheet (src/lib/callSheet.ts), already sent from
  the phone straight to api.anthropic.com on the shooter's own key with the
  browser-access header. No function in api/ reads an Anthropic key; no
  revision of .env.example ever held a value.
- So BYOK is the app as it stands. This batch holds it there with a test
  (tests/byokNoServer.test.ts, src/components/byokNoKey.test.tsx): no api/ file talks to Anthropic, one caller in
  src, absolute to api.anthropic.com, the key never in a URL; with no key the
  card asks for one and fetches nothing; src/core never imports the key or the
  model call.
- The shared-key fallback is PARKED, not built. Per-device and global daily
  caps need a counter that outlives one function call, and the app has no
  database (CLAUDE.md). Building it would put the owner's key back on a public
  URL, the hole 957dff5 closed. Cap numbers: none chosen, because no shared key
  exists; the owner's spend from strangers is zero by construction. If testers
  need it later, it needs a store (Vercel KV or similar) and an owner decision.
- Settings copy is the brief's sentence: "Your key stays on this phone. It’s
  sent only to Anthropic, never to us." The call sheet's "Add one in About,
  under Your API key" and its 401 line pointed at a place the field left in
  Batch G; both now say Settings › More, under AI key and model.

## §2 Repo audit

- Results in docs/private/repo-audit-2026-12.md (gitignored), one line per
  check. No secret, name or email is in it or here.
- docs/private/denylist.txt does not exist; the name checks used what the run
  knew. The GPS and street checks can only be closed against that list.
- The repo is already public and MIT, so the audit is about narrowing what has
  been out, not keeping it in. No history was rewritten (the batch's rule).

## §3 Licence placeholder

- PARKED. The repo has an MIT LICENSE since 5c83eb4 (8 Sep), package.json says
  MIT, and the Credits page says "MIT licence". A LICENSE-PENDING.md saying
  "don't reuse this code until a LICENSE file is added" would contradict a
  licence already granted on public code, and removing the MIT file is picking
  a licence, which the batch says not to do. Owner's call: keep MIT, or
  relicense from a given commit on (what is already out stays MIT).
