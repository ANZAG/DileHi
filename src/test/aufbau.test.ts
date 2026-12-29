// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Der Aufbau des Programms: Seiten nutzen Bausteine, Bausteine nutzen Hooks,
 * Hooks nutzen den Datenzugriff, und der kennt keinen von ihnen. Was es schon
 * als gemeinsamen Helfer gibt, wird nicht ein zweites Mal geschrieben.
 */
const dateien = readdirSync("src", { recursive: true, encoding: "utf8" })
  .map((d) => `src/${d.replace(/\\/g, "/")}`)
  .filter((d) => /\.tsx?$/.test(d) && !d.startsWith("src/test/") && !d.endsWith(".d.ts"));
const text = new Map(dateien.map((d) => [d, readFileSync(d, "utf8")]));

function importe(datei: string): string[] {
  return [...text.get(datei)!.matchAll(/(?:from |^import )"((?:@\/|\.)[^"]+)"/gm)].map(([, ziel]) => {
    const pfad = ziel.startsWith("@/") ? `src/${ziel.slice(2)}` : normalize(join(dirname(datei), ziel)).replace(/\\/g, "/");
    return [pfad, `${pfad}.ts`, `${pfad}.tsx`, `${pfad}/index.ts`].find((p) => text.has(p)) ?? pfad;
  });
}

/** Die Scan-Bausteine reichen sich ihre Typen gegenseitig weiter. */
const istScan = (datei: string) => /\/scan\/|Scannen/.test(datei);

describe("Aufbau", () => {
  it("Datenzugriff und Rechenregeln kennen weder Seiten noch Bausteine noch Hooks", () => {
    const erlaubt = ["src/lib/abfragen.ts → src/hooks/use-toast.ts"];
    const verstoesse = dateien
      .filter((d) => /^src\/(daten|lib)\//.test(d))
      .flatMap((d) => importe(d).filter((i) => /^src\/(pages|components|hooks)\//.test(i)).map((i) => `${d} → ${i}`));
    expect(verstoesse.filter((v) => !erlaubt.includes(v))).toEqual([]);
  });

  it("keine zwei Dateien setzen einander voraus", () => {
    const ringe: string[] = [];
    const fertig = new Set<string>();
    const besuche = (datei: string, weg: string[]) => {
      if (weg.includes(datei)) {
        ringe.push([...weg.slice(weg.indexOf(datei)), datei].join(" → "));
        return;
      }
      if (fertig.has(datei) || !text.has(datei)) return;
      for (const i of importe(datei)) besuche(i, [...weg, datei]);
      fertig.add(datei);
    };
    for (const d of dateien) besuche(d, []);
    expect(ringe.filter((r) => !istScan(r))).toEqual([]);
  });
});

describe("Gemeinsame Helfer", () => {
  const regeln: [was: string, muster: RegExp, helfer: string[]][] = [
    ["Datum und Uhrzeit: lib/datum, lib/datumsmuster", /\.toLocale(Date|Time)String\(|locale: de\b/, ["src/lib/datum.ts", "src/lib/datumsmuster.ts"]],
    ["Beträge: lib/geld", /toFixed\(2\)|currency: "EUR"/, ["src/lib/geld.ts"]],
    ["Lesbare Schlüssel und Adressen: lib/kurzname", /replace\(\/ä\/g/, ["src/lib/kurzname.ts"]],
    ["Dateien anbieten: lib/herunterladen", /\.download = /, ["src/lib/herunterladen.ts"]],
    ["Text kopieren: hooks/useKopieren", /clipboard\??\.writeText/, ["src/hooks/useKopieren.ts"]],
    ["Merken im Browser: lib/merker", /\b(local|session)Storage\.(get|set|remove)Item/, [
      "src/lib/merker.ts",
      // Diese beiden müssen wissen, ob der Speicher gesperrt ist: Ohne Zählung kein Neuladen.
      "src/lib/nachladen.ts", "src/lib/recovery.ts",
    ]],
  ];

  it.each(regeln)("%s", (_, muster, helfer) => {
    expect(dateien.filter((d) => !istScan(d) && !helfer.includes(d) && muster.test(text.get(d)!))).toEqual([]);
  });
});
