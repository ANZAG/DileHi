#!/bin/bash
# Nur in der Cloud: Dort beginnt jede Sitzung ohne node_modules. Auf dem eigenen
# Rechner bleibt die Installation Sache des Menschen.
[ "$CLAUDE_CODE_REMOTE" = "true" ] || exit 0
cd "$CLAUDE_PROJECT_DIR" || exit 0
[ -d node_modules ] && exit 0

# Die Ausgabe landet im Kontext der Sitzung, deshalb nur das Ergebnis.
if ausgabe=$(npm ci --no-audit --no-fund 2>&1); then
  echo "Abhängigkeiten sind installiert."
else
  echo "npm ci ist fehlgeschlagen; Prüfungen laufen erst nach der Behebung:"
  echo "$ausgabe" | tail -n 15
fi
exit 0
