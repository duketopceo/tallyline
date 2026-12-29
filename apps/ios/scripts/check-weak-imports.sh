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

# Xcode embeds Apple's test frameworks (for example XCUIAutomation) into the
# simulator app. Their own weak imports are not app code and cannot be fixed here.
is_apple_framework_binary() {
  local dir
  dir=$(dirname "$1")
  while [[ "$dir" != "/" && "$dir" != "." ]]; do
    if [[ "$dir" == *.framework ]]; then
      local bundle_id=""
      if [[ -f "$dir/Info.plist" ]]; then
        bundle_id=$(plutil -extract CFBundleIdentifier raw -o - "$dir/Info.plist" 2>/dev/null || true)
      fi
      [[ "$bundle_id" == com.apple.* ]]
      return
    fi
    dir=$(dirname "$dir")
  done
  return 1
}

checked=0
for root in "$@"; do
  [[ -d "$root" ]] || { echo "error: bundle not found: $root" >&2; exit 1; }
  while IFS= read -r -d '' binary; do
    kind=$(file -b "$binary") || {
      echo "error: failed to inspect $binary with file" >&2
      exit 1
    }
    [[ "$kind" == Mach-O* ]] || continue
    if is_apple_framework_binary "$binary"; then continue; fi
    checked=$((checked + 1))
    if ! fixups=$(dyld_info -fixups "$binary" 2>&1); then
      echo "error: failed to inspect $binary with dyld_info:" >&2
      printf '%s\n' "$fixups" >&2
      exit 1
    fi
    matches=$(printf '%s\n' "$fixups" | awk '/bind[[:space:]]+Foundation\// && /\[weak-import\]/') || {
      echo "error: failed to scan dyld_info output for $binary" >&2
      exit 1
    }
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
