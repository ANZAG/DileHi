import { describe, expect, it } from "vitest";
import { angabenVereinen, isbnFinden, titelseiteLesen, type GeleseneSeite } from "@/lib/scan/titelei";
import type { Wort } from "@/lib/scan/pdf";

/** Eine Zeile aus Wörtern gleicher Höhe, von links nach rechts. */
function zeile(text: string, oben: number, hoehe: number, sicher = 90): Wort[] {
  let x = 100;
  return text.split(" ").map((t) => {
    const w = { text: t, x0: x, y0: oben, x1: x + t.length * hoehe * 0.6, y1: oben + hoehe, sicher };
    x = w.x1 + hoehe * 0.4;
    return w;
  });
}

function seite(...zeilen: Wort[][]): GeleseneSeite {
  const woerter = zeilen.flat();
  return { text: zeilen.map((z) => z.map((w) => w.text).join(" ")).join("\n"), woerter };
}

/** Eine Textseite in Brotschrift (20 px). */
function textseite(): GeleseneSeite {
  const z: Wort[][] = [];
  for (let i = 0; i < 30; i++) z.push(zeile("Die Truppen des Herzogtums zogen im Frühjahr nach Spanien", 100 + i * 30, 20));
  return seite(...z);
}

describe("titelseiteLesen", () => {
  it("findet Titel, Autor und Jahr auf der Titelseite", () => {
    const titel = seite(
      zeile("Das herzoglich-nassauische", 300, 60),
      zeile("Militär 1806–1866", 380, 58),
      zeile("von", 520, 22),
      zeile("Peter Wacker", 560, 30),
      zeile("Mit 40 Abbildungen", 700, 18),
      zeile("Wiesbaden 1998", 1100, 20),
    );
    const vorne = [seite(zeile("Wacker", 200, 40)), titel, textseite(), textseite()];
    expect(titelseiteLesen(vorne)).toEqual({ titel: "Das herzoglich-nassauische Militär 1806–1866", autor: "Peter Wacker", jahr: "1998" });
  });

  it("fügt getrennte Wörter am Zeilenende zusammen und liest „von“ in der Zeile", () => {
    const titel = seite(
      zeile("Geschichte der Ver-", 300, 50),
      zeile("bündeten Truppen", 370, 50),
      zeile("von Karl Mustermann, Hauptmann a. D.", 500, 24),
    );
    const r = titelseiteLesen([titel, textseite(), textseite()]);
    expect(r.titel).toBe("Geschichte der Verbündeten Truppen");
    expect(r.autor).toBe("Karl Mustermann");
  });

  it("liest mehrere Verfasser über dem Titel, auch nebeneinander, und übergeht den Verlag", () => {
    const zwei = [...zeile("Guntram Müller-Schellenberg", 150, 38), ...zeile("Walter Rosenwald", 150, 38).map((w) => ({ ...w, x0: w.x0 + 900, x1: w.x1 + 900 }))];
    const titel = seite(
      zwei,
      zeile("Peter Wacker", 230, 36),
      zeile("Das herzoglich-nassauische", 495, 56),
      zeile("Militär 1806–1866", 633, 54),
      zeile("in vier Bänden herausgegeben von Guntram Müller-Schellenberg", 782, 26),
      zeile("Schellenberg’sche Verlagsbuchhandlung", 1460, 64),
    );
    expect(titelseiteLesen([titel, textseite(), textseite(), textseite()])).toEqual({
      titel: "Das herzoglich-nassauische Militär 1806–1866",
      autor: "Guntram Müller-Schellenberg, Walter Rosenwald, Peter Wacker",
    });
  });

  it("nimmt das Jahr aus dem Impressum, wenn die Titelseite keins hat", () => {
    const titel = seite(zeile("Uniformen", 300, 60), zeile("von Karl Mustermann", 500, 24));
    const impressum = seite(zeile("© 1998 Verlag Musterstadt", 1000, 18));
    expect(titelseiteLesen([titel, impressum, textseite()]).jahr).toBe("1998");
  });

  it("lässt unsicher gelesene Zierschrift aus", () => {
    const titel = seite(zeile("~~ꝏꝏ~~", 100, 90, 20), zeile("Uniformen", 300, 50), zeile("Leipzig 1875", 900, 20));
    expect(titelseiteLesen([titel, textseite()]).titel).toBe("Uniformen");
  });

  it("ohne grosse Schrift keine Titelseite", () => {
    expect(titelseiteLesen([textseite(), textseite()])).toEqual({});
  });

  it("eine Textseite mit Kapitelüberschrift ist keine Titelseite", () => {
    const kapitel = textseite();
    kapitel.woerter = [...zeile("Erstes Kapitel", 20, 50), ...(kapitel.woerter ?? [])];
    expect(titelseiteLesen([kapitel, textseite()])).toEqual({});
  });
});

describe("isbnFinden", () => {
  it("liest ISBN-13 mit Strichen und prüft die Prüfziffer", () => {
    expect(isbnFinden("Alle Rechte vorbehalten\nISBN 978-3-16-148410-0\nPrinted in Germany")).toBe("9783161484100");
  });

  it("nimmt ISBN-10 mit X", () => {
    expect(isbnFinden("ISBN: 3-8062-1204-X")).toBe("380621204X");
  });

  it("verwirft verlesene Nummern", () => {
    expect(isbnFinden("ISBN 978-3-16-148410-1")).toBeNull();
    expect(isbnFinden("Seite 978 3406 59150 5")).toBeNull();
  });

  it("zieht 13 Stellen vor, wenn beide da sind", () => {
    expect(isbnFinden("ISBN 3-16-148410-X\nISBN-13: 978-3-16-148410-0")).toBe("9783161484100");
  });
});

describe("angabenVereinen", () => {
  it("der Katalog geht vor, die Titelseite füllt Lücken", () => {
    expect(angabenVereinen({ titel: "Katalogtitel" }, { titel: "Gelesen", autor: "Karl", jahr: "1900" })).toEqual({ titel: "Katalogtitel", autor: "Karl", jahr: "1900" });
    expect(angabenVereinen(null, { titel: "Gelesen" })).toEqual({ titel: "Gelesen", autor: undefined, jahr: undefined });
  });
});
