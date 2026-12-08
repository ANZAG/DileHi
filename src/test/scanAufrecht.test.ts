// @vitest-environment node
import { describe, expect, it } from "vitest";
import { seiteAufbereiten, stehtAufDemKopf, textAufrecht, type Befund } from "@/lib/scan/aufbereitung";
import type { Pixel } from "@/lib/scan/geometrie";

/**
 * Kopfstand ohne Texterkennung: An einer künstlichen Seite, deren
 * „Buchstaben“ wie Schrift öfter nach oben (b d h k l) als nach unten
 * (g p q) aus der Zeile ragen.
 */
function schriftseite(breite = 600, hoehe = 800): Pixel {
  const d = new Uint8ClampedArray(breite * hoehe * 4);
  for (let y = 0; y < hoehe; y++) for (let x = 0; x < breite; x++) {
    let v = 220;
    const zeile = Math.floor((y - 60) / 24), inZeile = (y - 60) % 24;
    if (y > 60 && y < hoehe - 60 && zeile >= 0 && x > 50 && x < breite - 50) {
      const imWort = (x - 50 + zeile * 7) % 45;
      const wort = Math.floor((x - 50 + zeile * 7) / 45);
      if (imWort < 36 && (wort + zeile) % 7 !== 3) {
        // Ein Buchstabe ist 6 px breit; 4 von 10 ragen nach oben, 1 von 10 nach unten.
        const buchstabe = Math.floor(imWort / 6) + wort * 6 + zeile * 3;
        const stamm = imWort % 6 < 2;
        const art = (buchstabe * 7) % 10;
        if (inZeile >= 8 && inZeile < 16) v = 60;
        else if (stamm && art < 4 && inZeile >= 2 && inZeile < 8) v = 60;
        else if (stamm && art === 9 && inZeile >= 16 && inZeile < 22) v = 60;
      }
    }
    const i = (y * breite + x) * 4;
    d[i] = v; d[i + 1] = v * 0.97; d[i + 2] = v * 0.88; d[i + 3] = 255;
  }
  return { breite, hoehe, daten: d };
}

function umdrehen(bild: Pixel): Pixel {
  const n = bild.breite * bild.hoehe;
  const d = new Uint8ClampedArray(bild.daten.length);
  for (let i = 0; i < n; i++) d.set(bild.daten.subarray(i * 4, i * 4 + 4), (n - 1 - i) * 4);
  return { ...bild, daten: d };
}

const befund = (aufrecht?: number) => ({ aufrecht }) as Befund;

describe("textAufrecht", () => {
  it("aufrechte Schrift liegt deutlich über null, umgedrehte deutlich darunter", () => {
    const seite = schriftseite();
    const a = textAufrecht(seite);
    const b = textAufrecht(umdrehen(seite));
    expect(a.zeilen).toBeGreaterThanOrEqual(20);
    expect(a.wert).toBeGreaterThan(0.3);
    expect(b.wert).toBeLessThan(-0.3);
  });

  it("ohne Zeilen bleibt es unentschieden", () => {
    const leer = { breite: 400, hoehe: 500, daten: new Uint8ClampedArray(400 * 500 * 4).fill(240) };
    expect(textAufrecht(leer).wert).toBe(0);
  });

  it("die Aufbereitung trägt den Wert in den Befund ein", () => {
    const { befund: gerade } = seiteAufbereiten(schriftseite(), { farbig: false });
    const { befund: kopf } = seiteAufbereiten(umdrehen(schriftseite()), { farbig: false });
    expect(gerade.aufrecht).toBeGreaterThan(0.3);
    expect(kopf.aufrecht).toBeLessThan(-0.3);
    expect(stehtAufDemKopf([gerade])).toBe(false);
    expect(stehtAufDemKopf([kopf])).toBe(true);
  });
});

describe("stehtAufDemKopf", () => {
  it("entscheidet nur, wenn eine Seite messbar war", () => {
    expect(stehtAufDemKopf([])).toBe(false);
    expect(stehtAufDemKopf([undefined, befund()])).toBe(false);
  });

  it("eine Bildseite neben einer verkehrten Textseite hindert nicht", () => {
    expect(stehtAufDemKopf([befund(), befund(-0.4)])).toBe(true);
  });

  it("eine deutlich aufrechte Hälfte verhindert das Drehen", () => {
    expect(stehtAufDemKopf([befund(0.3), befund(-0.6)])).toBe(false);
  });

  it("schwache Werte reichen nicht", () => {
    expect(stehtAufDemKopf([befund(-0.1), befund(-0.12)])).toBe(false);
  });
});
