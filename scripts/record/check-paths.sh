#!/bin/sh
# THE RECORD WRITES ONLY public/record/ (LEDGER-0, 1). Fails, naming the
# paths, when the run changed anything else: staged, unstaged or untracked
# (or, with a base, any commit in base..HEAD). .github/workflows/record.yml
# runs it before it commits; tests/recordPaths.test.ts proves it fails on a
# touch outside public/record/.
#
#   sh scripts/record/check-paths.sh            this run's changes
#   sh scripts/record/check-paths.sh <base>     the commits since <base>
set -eu
if [ "$#" -gt 0 ]; then
  changed=$(git diff --name-only "$1" HEAD)
else
  changed=$( (git diff --cached --name-only; git diff --name-only; git ls-files --others --exclude-standard) | sort -u)
fi
bad=$(printf '%s\n' "$changed" | grep -v '^$' | grep -v '^public/record/' || true)
if [ -n "$bad" ]; then
  echo "record: refusing, the run changed files outside public/record/:" >&2
  printf '%s\n' "$bad" | sed 's/^/  /' >&2
  exit 1
fi
echo "record: every changed path is under public/record/"
