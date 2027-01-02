import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** Wurzelklassen des Rahmens, auf die sich die Bände absichtlich beziehen. */
const GEMEINSAM = new Set(["start", "verw", "seite", "buch"]);

const lies = (ordner: string): string[] =>
  readdirSync(ordner, { recursive: true, encoding: "utf8" })
    .filter((datei) => datei.endsWith(".tsx"))
    .map((datei) => join(ordner, datei));

/** Klassen, mit denen ein Selektor des Stylesheets beginnt, die also überall greifen. */
const offeneKlassen = (css: string) =>
  new Set(
    [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}@;]+)\{/g)]
      .flatMap(([, selektoren]) => selektoren.split(/,(?![^(]*\))/))
      .map((selektor) => /^\s*\.([\w-]+)/.exec(selektor)?.[1])
      .filter((klasse): klasse is string => !!klasse && !GEMEINSAM.has(klasse)),
  );

describe("Stil der Bibliotheksbände", () => {
  // Alle Seiten laden dasselbe Stylesheet. Eine Regel ohne `.buch` davor träfe
  // gleichnamige Elemente im übrigen Mitgliederbereich, etwa die Seitenleiste.
  it("trifft keine Elemente außerhalb der Bibliothek", () => {
    const offen = offeneKlassen(["band", "spiele", "uebungen"].map((name) => readFileSync(`src/neu/stil/${name}.css`, "utf8")).join("\n"));
    const treffer = lies("src/neu")
      .filter((datei) => !/bibliothek/i.test(datei))
      .flatMap((datei) =>
        [...readFileSync(datei, "utf8").matchAll(/className=(?:"([^"]*)"|\{`([^`]*)`\})/g)]
          .flatMap(([, fest, vorlage]) => (fest ?? vorlage).split(/[\s"'${}?:]+/))
          .filter((klasse) => offen.has(klasse))
          .map((klasse) => `${datei}: .${klasse}`),
      );
    expect([...new Set(treffer)]).toEqual([]);
  });

  // Die gezeichneten Linien einer Karte liegen absolut in ihrer Abbildung. Steht
  // die auf `static`, landet die Karte am Seitenanfang und verdeckt den Titel.
  it("lässt Abbildungen neben dem Text auf jeder Breite Bezug für ihre Linien sein", () => {
    const css = readFileSync("src/neu/stil/band.css", "utf8");
    expect(css).toMatch(/\.daneben>figure\{position:/);
    expect(css).not.toMatch(/\.daneben>figure\{[^}]*position:static/);
  });
});
