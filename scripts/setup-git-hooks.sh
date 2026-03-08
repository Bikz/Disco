#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

if ! git -C "$repo_root" rev-parse --show-toplevel >/dev/null 2>&1; then
  echo "Disco git hooks can only be installed inside a git repository." >&2
  exit 1
fi

git -C "$repo_root" config core.hooksPath .githooks

echo "Configured local git hooks for Disco."
echo "Git will now run .githooks/pre-commit and .githooks/pre-push in this repo."
