// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
// @ts-expect-error -- Bauwerkzeug ohne Typangaben
import { PNG } from "pngjs";
// @ts-expect-error -- Bauskript ohne Typangaben
import { mitSymbol, quadrat, symbolAus } from "../../scripts/vorabSymbol.mjs";

const ADRESSE = "https://beispiel.supabase.co/storage/v1/object/public/gallery/branding/wappen.png";

function einfarbig(breite: number, hoehe: number, farbe = [255, 193, 36, 255]): Buffer {
  const png = new PNG({ width: breite, height: hoehe });
  for (let i = 0; i < breite * hoehe; i++) png.data.set(farbe, i * 4);
  return PNG.sync.write(png);
}

const punkt = (daten: Buffer, x: number, y: number) => {
  const png = PNG.sync.read(daten);
  return [...png.data.subarray((y * png.width + x) * 4, (y * png.width + x) * 4 + 4)];
};

describe("Das eigene Symbol im Build", () => {
  it("ersetzt aus einem grossen PNG jede mitgelieferte Datei", () => {
    const { dateien, links, kante } = symbolAus(einfarbig(512, 512), ADRESSE);
    expect(Object.keys(dateien).sort()).toEqual(
      ["apple-touch-icon.png", "favicon.ico", "icon-192.png", "icon-512.png", "icon-maskable-512.png"]);
    expect(PNG.sync.read(dateien["icon-192.png"]).width).toBe(192);
    expect(links).toHaveLength(2);
    expect(kante).toBe(512);
  });

  it("macht aus einem kleinen PNG nur die favicon.ico", () => {
    const { dateien, links } = symbolAus(einfarbig(32, 32), ADRESSE);
    expect(Object.keys(dateien)).toEqual(["favicon.ico"]);
    expect(links).toEqual([`<link rel="icon" href="/favicon.ico" sizes="48x48" />`]);
  });

  it("verlinkt Formate, die sich nicht umrechnen lassen, im Speicher", () => {
    const { dateien, links } = symbolAus(Buffer.from("<svg/>"), "https://x.test/a&b.svg");
    expect(dateien).toEqual({});
    expect(links).toEqual([`<link rel="icon" href="https://x.test/a&amp;b.svg" />`]);
  });

  it("verzerrt ein hohes Bild nicht, sondern setzt es mittig", () => {
    const ergebnis = quadrat(PNG.sync.read(einfarbig(50, 100)), 40);
    expect(punkt(ergebnis, 20, 20)).toEqual([255, 193, 36, 255]);
    expect(punkt(ergebnis, 2, 20)[3]).toBe(0);
  });

  it("füllt den Grund, wo keine Durchsichtigkeit erlaubt ist", () => {
    const { dateien } = symbolAus(einfarbig(512, 512), ADRESSE);
    expect(punkt(dateien["apple-touch-icon.png"], 0, 0)).toEqual([255, 255, 255, 255]);
  });

  it("lässt im HTML keinen mitgelieferten Icon-Link stehen", () => {
    const { links } = symbolAus(einfarbig(512, 512), ADRESSE);
    const seite = mitSymbol(readFileSync("index.html", "utf-8"), links);
    expect(seite).not.toContain("favicon.svg");
    expect(seite.match(/rel="(alternate )?icon"/g)).toHaveLength(2);
    expect(seite).toContain(`rel="apple-touch-icon"`);
    expect(seite.indexOf("/favicon.ico")).toBeLessThan(seite.indexOf("</head>"));
  });
});
