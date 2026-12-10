# SIMPLE-8 · parked pieces (9 Dec evening run, hard stop 00:04)

Each is written in full; none is on main. Apply with `git apply --3way --index`, then run the whole suite,
tsc, lint and the audits named below before gating. Each `.msg.txt` is the commit message drafted for it.

## our-record-code-4.2b.patch + our-record-workflow-4.2b.patch · Our record's builder and nightly workflow
Base: the tree a646ba6c (= 4.2 as landed in 1f1b6ae for these files); the workflow patch is on top of
the code patch (tree b39b6bcc). Jwilly decided (9 Dec, in his own message): a separate workflow whose
only write permission is public/record/, model-skill stays read-only, the page under Menu › About, off
until the first nightly run has data. The workflow patch also edits CLAUDE.md's Pushing section
("one exception, two workflows").
The builder (scripts/record/build-record.ts, src/core/ourRecordBuild.ts) scores "now" (day-ahead run at
VB Pier and Sandbridge vs KNTU/KORF) and tide (CBBT 8638863 predicted vs observed). Never run live.
Not run: tests/workflowPermissions.test.ts (extended), the whole suite, any dry run.
