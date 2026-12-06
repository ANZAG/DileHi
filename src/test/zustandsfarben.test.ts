// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { hslToHex, kontrast } from "@/lib/farben";

/**
 * Die Zustandsfarben (index.css) müssen als Schrift lesbar sein – auf ihrer
 * eigenen Fläche und auf allem, worauf sie sonst stehen: Seitengrund, Kästen,
 * gedämpfte Flächen. Hell wie dunkel, mindestens 4,5 : 1.
 */

const css = readFileSync("src/index.css", "utf-8");

function block(selektor: string): Record<string, string> {
  const start = css.indexOf(`${selektor} {`);
  const inhalt = css.slice(start, css.indexOf("}", start));
  return Object.fromEntries([...inhalt.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}

function alsHex(token: string): string {
  const [h, s, l] = token.replace(/%/g, "").split(/\s+/).map(Number);
  return hslToHex({ h, s, l });
}

const ZUSTAENDE = ["gut", "warnung", "fehler", "info"];

describe.each([
  ["hell", ":root"],
  ["dunkel", ".dark"],
])("Zustandsfarben %s", (_name, selektor) => {
  const werte = block(selektor);

  it.each(ZUSTAENDE)("%s ist überall lesbar", (zustand) => {
    const schrift = alsHex(werte[`zustand-${zustand}`]);
    for (const grund of [`zustand-${zustand}-flaeche`, "background", "card", "muted"]) {
      expect(kontrast(schrift, alsHex(werte[grund])), `${zustand} auf ${grund}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});
