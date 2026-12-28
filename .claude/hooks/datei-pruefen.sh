#!/bin/bash
# Fehlercode 2 reicht die Ausgabe an Claude zurück, damit der Fehler sofort
# behoben wird und nicht erst in der CI auffällt.
datei=$(node -e '
  let s = ""; process.stdin.on("data", d => s += d).on("end", () =>
    console.log(JSON.parse(s).tool_input?.file_path ?? ""))')

case "$datei" in
  "$CLAUDE_PROJECT_DIR"/*.ts | "$CLAUDE_PROJECT_DIR"/*.tsx) ;;
  *) exit 0 ;;
esac
cd "$CLAUDE_PROJECT_DIR" || exit 0
[ -f "$datei" ] && [ -x node_modules/.bin/eslint ] || exit 0

if ! ausgabe=$(node_modules/.bin/eslint --quiet --no-warn-ignored "$datei" 2>&1); then
  echo "$ausgabe" >&2
  exit 2
fi
