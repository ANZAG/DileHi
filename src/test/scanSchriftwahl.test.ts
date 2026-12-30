import { describe, expect, it } from "vitest";
import { andereLiestBesser, schriftwechselZaehlen, type Schriftprobe } from "@/lib/scan/schriftwahl";

const textseite: Schriftprobe = { sicherheit: 90, andereBesser: false, zeichen: 2000, bildseite: false };
const spricht: Schriftprobe = { sicherheit: 55, andereBesser: true, zeichen: 1500, bildseite: false };
const bild: Schriftprobe = { ...spricht, bildseite: true };
const fastLeer: Schriftprobe = { ...spricht, zeichen: 40 };

/** Wechselt das Buch auf diesen Seiten die Schrift? */
function wechselt(seiten: Schriftprobe[]): boolean {
  let folge = 0;
  for (const seite of seiten) {
    const r = schriftwechselZaehlen(folge, seite);
    if (r.wechseln) return true;
    folge = r.folge;
  }
  return false;
}

describe("schriftwechselZaehlen", () => {
  it("wechselt nach drei Textseiten in Folge", () => {
    expect(wechselt([spricht, spricht])).toBe(false);
    expect(wechselt([spricht, spricht, spricht])).toBe(true);
  });

  it("wechselt nicht wegen Bildtafeln", () => {
    expect(wechselt([bild, bild, bild, bild])).toBe(false);
  });

  it("wechselt nicht wegen fast leerer Seiten", () => {
    expect(wechselt([fastLeer, fastLeer, fastLeer])).toBe(false);
  });

  it("beginnt von vorn, sobald eine Textseite sicher gelesen ist", () => {
    expect(wechselt([spricht, spricht, textseite, spricht, spricht])).toBe(false);
  });

  it("lässt sich von Bildern zwischen den Textseiten nicht aufhalten", () => {
    expect(wechselt([spricht, bild, spricht, fastLeer, spricht])).toBe(true);
  });
});

describe("andereLiestBesser", () => {
  it("lässt sich von einer Strichzeichnung nicht täuschen", () => {
    expect(andereLiestBesser({ sicherheit: 42, echteWoerter: 29 }, { sicherheit: 54, echteWoerter: 16 })).toBe(false);
  });

  it("erkennt eine Seite in der anderen Schrift", () => {
    expect(andereLiestBesser({ sicherheit: 48, echteWoerter: 120 }, { sicherheit: 88, echteWoerter: 310 })).toBe(true);
  });

  it("bleibt bei der Schrift des Buchs, wenn beide ähnlich lesen", () => {
    expect(andereLiestBesser({ sicherheit: 49, echteWoerter: 105 }, { sicherheit: 53, echteWoerter: 130 })).toBe(false);
  });
});
