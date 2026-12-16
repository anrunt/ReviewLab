#!/bin/sh
set -eu

root=$(git rev-parse --show-toplevel)
cd "$root"

if [ ! -x .githooks/pre-commit ]; then
  printf '%s\n' 'Cannot install hooks: the versioned pre-commit hook is missing or not executable.' >&2
  exit 1
fi

if configured_path=$(git config --get-all core.hooksPath); then
  if [ "$configured_path" = '.githooks' ]; then
    printf '%s\n' 'Versioned hooks are already active.'
    exit 0
  fi

  printf '%s\n' 'Existing core.hooksPath left unchanged. To combine hooks, add pnpm check to your existing pre-commit hook.' >&2
  exit 1
fi

hooks_dir=$(git rev-parse --git-path hooks)

for hook in "$hooks_dir"/*; do
  case "$hook" in
    *.sample) continue ;;
  esac

  if [ -e "$hook" ] || [ -L "$hook" ]; then
    printf '%s\n' "Existing hook entry left unchanged: $hook. To combine hooks, add pnpm check to your existing pre-commit hook." >&2
    exit 1
  fi
done

git config --local core.hooksPath .githooks
printf '%s\n' 'Installed the versioned pre-commit hook for this repository.'
