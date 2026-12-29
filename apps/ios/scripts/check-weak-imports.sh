#!/usr/bin/env bash
# Fail when an app, extension, or debug dylib weakly imports a Foundation symbol.
# A newer SDK can emit a weak reference to a symbol absent from the device runtime;
# it resolves to null and crashes the first caller with PC=0. See Cairn crash
# 2026-12-28 (Date.<=) and the Kate/Nimbus/Tallyline weak-import fixes.
set -euo pipefail

if [[ $# -lt 1 ]]; then
  echo "usage: $0 /path/to/App.app [...]" >&2
  exit 2
fi

checked=0
for root in "$@"; do
  [[ -d "$root" ]] || { echo "error: bundle not found: $root" >&2; exit 1; }
  while IFS= read -r -d '' binary; do
    if ! file -b "$binary" | grep -q '^Mach-O'; then continue; fi
    checked=$((checked + 1))
    matches=$(dyld_info -fixups "$binary" 2>/dev/null | awk '/bind[[:space:]]+Foundation\// && /\[weak-import\]/') || true
    if [[ -n "$matches" ]]; then
      echo "error: $binary weakly imports Foundation symbols:" >&2
      printf '%s\n' "$matches" >&2
      exit 1
    fi
  done < <(find "$root" -type f -print0)
done

if [[ $checked -eq 0 ]]; then
  echo "error: no Mach-O binaries found in: $*" >&2
  exit 1
fi

echo "ok: no weak Foundation imports in $checked binaries"
