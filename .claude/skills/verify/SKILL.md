---
name: verify
description: Prüft eine Änderung an diesem Projekt von Anfang bis Ende – CI-Prüfungen und Verhalten im Browser. Vor jedem Commit verwenden, der mehr als Texte oder Dokumentation ändert.
---

# Änderung prüfen

Ziel ist ein Beleg, dass die Änderung tut, was sie soll. Grüne Tests allein
genügen nicht.

## 1. Prüfungen der CI

Unabhängig voneinander, deshalb gleichzeitig starten:

- `npm run lint`
- `npm run seo:check`
- `npx tsc --noEmit -p tsconfig.app.json`
- `npm run functions:check` (Edge Functions)
- `npm test` (etwa eine Minute; spielt auch die Migrationen durch)

`npm run build` zusätzlich, wenn sich Vite-Konfiguration, Abhängigkeiten oder
`scripts/` geändert haben.

## 2. Verhalten im Browser

Bei jeder Änderung, die man in der Oberfläche sieht. Gibt es keine `.env.local`,
startet die Oberfläche mit Platzhaltern:

```sh
VITE_SUPABASE_URL=http://127.0.0.1:54321 VITE_SUPABASE_PUBLISHABLE_KEY=platzhalter \
  npx vite --host 127.0.0.1
```

`--host 127.0.0.1` ist in der Cloud nötig, weil es dort kein IPv6 gibt und der
Server sonst nicht startet. Texterkennung braucht vorher
`node scripts/ocr-dateien.mjs`.

Mit Platzhaltern erscheint nur das Gerüst der Seite, und abgelehnte Verbindungen
in der Konsole sind normal. Braucht die Ansicht Daten, die Antworten von
Supabase in Playwright mit `page.route` nachstellen. Reicht das nicht, nach
einem Testzugang fragen. Nie gegen die Datenbank eines echten Vereins prüfen.

Die betroffene Ansicht bedienen, schmal (390 px) und breit ansehen und versuchen,
sie kaputtzumachen: leere Listen, lange Texte, doppelte Klicks, fehlende Rechte.

## 3. Bericht

Nennen, was gelaufen ist und was herauskam, bei sichtbaren Änderungen mit
Bildschirmfoto. Was nicht geprüft werden konnte, ausdrücklich dazuschreiben.
