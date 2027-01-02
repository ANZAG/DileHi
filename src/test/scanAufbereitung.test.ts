// @vitest-environment node
import { describe, expect, it } from "vitest";
import { abbildungenBisKante, aufbereiten, farbAnteil, farbigeAbbildung, FARB_GRENZE, geradeDrehen, randSaeubern, randSchattenWeissen, schaerfeMessen, schwarzenRandAbschneiden, seiteAufbereiten, textLage, vierteldrehen, type Befund } from "@/lib/scan/aufbereitung";
import { lesbarkeit, lesbarkeitOhneText, pruefungFuer, seitePruefen, streifenLesbarkeit } from "@/lib/scan/pruefung";
import type { Pixel } from "@/lib/scan/geometrie";

/**
 * Aufbereitung einer Seite: Beleuchtung ausgleichen, Lage und Schärfe
 * erkennen – an einer künstlichen Textseite mit Schatten am Bund.
 */

/** Eine „Textseite“: Zeilen aus kurzen Balken (Wörter), Papier mit Verlauf. */
function textseite(breite = 600, hoehe = 800, opt: { schatten?: boolean; weich?: boolean } = {}): Pixel {
  const d = new Uint8ClampedArray(breite * hoehe * 4);
  for (let y = 0; y < hoehe; y++) for (let x = 0; x < breite; x++) {
    // Papier: rechts (Bund) dunkler, gelblich.
    const papier = opt.schatten ? 220 - 120 * Math.max(0, (x - breite * 0.6) / (breite * 0.4)) ** 2 : 220;
    let v = papier;
    const zeile = Math.floor((y - 60) / 24), inZeile = (y - 60) % 24;
    if (y > 60 && y < hoehe - 60 && zeile >= 0 && inZeile >= 6 && inZeile < 16 && x > 50 && x < breite - 50) {
      const wort = Math.floor((x - 50 + zeile * 7) / 45);
      if ((x - 50 + zeile * 7) % 45 < 36 && (wort + zeile) % 7 !== 3) v = opt.schatten ? papier * 0.35 : 60;
    }
    const i = (y * breite + x) * 4;
    d[i] = v; d[i + 1] = v * 0.97; d[i + 2] = v * 0.88; d[i + 3] = 255;
  }
  const bild = { breite, hoehe, daten: d };
  if (!opt.weich) return bild;
  // Weichzeichnen (unscharfes Foto): dreimal 5 × 5 mitteln.
  let a = bild;
  for (let r = 0; r < 3; r++) {
    const n = new Uint8ClampedArray(d.length);
    for (let y = 0; y < hoehe; y++) for (let x = 0; x < breite; x++) for (let c = 0; c < 4; c++) {
      let s = 0, k = 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const xx = Math.min(breite - 1, Math.max(0, x + dx)), yy = Math.min(hoehe - 1, Math.max(0, y + dy));
        s += a.daten[(yy * breite + xx) * 4 + c]; k++;
      }
      n[(y * breite + x) * 4 + c] = s / k;
    }
    a = { breite, hoehe, daten: n };
  }
  return a;
}

const hell = (b: Pixel, x: number, y: number) => b.daten[(y * b.breite + x) * 4];

describe("Aufbereitung", () => {
  it("macht das Papier überall gleich hell, auch im Schatten am Bund", () => {
    const b = textseite(600, 800, { schatten: true });
    expect(hell(b, 580, 30)).toBeLessThan(120);
    aufbereiten(b, { farbig: false });
    // Papier oben links und im Schatten rechts: beide fast weiss.
    expect(hell(b, 20, 30)).toBeGreaterThan(235);
    expect(hell(b, 580, 30)).toBeGreaterThan(225);
    // Schrift im Schatten bleibt dunkel.
    let dunkelste = 255;
    for (let y = 400; y < 430; y++) for (let x = 500; x < 550; x++) dunkelste = Math.min(dunkelste, hell(b, x, y));
    expect(dunkelste).toBeLessThan(60);
  });

  it("findet eine Schräglage und dreht sie zurück", () => {
    const b = textseite();
    aufbereiten(b, { farbig: false });
    expect(Math.abs(textLage(b).schraeg)).toBeLessThan(0.3);
    const schief = geradeDrehen(b, 2);
    const gemessen = textLage(schief).schraeg;
    expect(gemessen).toBeGreaterThan(1.4);
    expect(gemessen).toBeLessThan(2.6);
    const { befund } = seiteAufbereiten(schief, { farbig: false });
    expect(befund.schraeg).toBeCloseTo(gemessen, 5);
  });

  it("erkennt eine um 90° gedrehte Textseite und dreht sie hochkant", () => {
    const quer = vierteldrehen(textseite());
    expect(quer.breite).toBe(800);
    const { bild, befund } = seiteAufbereiten(quer, { farbig: false });
    expect(befund.quer).toBe(true);
    expect(bild.breite).toBe(600);
    expect(textLage(bild).quer).toBe(false);
  });

  it("erkennt leere und dunkle Seiten", () => {
    const leer = textseite(400, 500);
    for (let i = 0; i < leer.daten.length; i += 4) { leer.daten[i] = 215; leer.daten[i + 1] = 210; leer.daten[i + 2] = 195; }
    expect(seiteAufbereiten(leer, { farbig: false }).befund.leer).toBe(true);
    const dunkel = textseite(400, 500);
    for (let i = 0; i < dunkel.daten.length; i += 4) {
      const v = dunkel.daten[i] > 150 ? 50 : 230; // helle Schrift auf dunklem Grund
      dunkel.daten[i] = v * 0.5; dunkel.daten[i + 1] = v * 0.6; dunkel.daten[i + 2] = v;
    }
    const b = seiteAufbereiten(dunkel, { farbig: false }).befund;
    expect(b.dunkel).toBe(true);
    expect(b.leer).toBe(false);
  });

  it("dreht eine leere Seite nicht nach einer einzelnen schrägen Kante am Rand", () => {
    const leer = textseite(600, 800);
    for (let i = 0; i < leer.daten.length; i += 4) { leer.daten[i] = 215; leer.daten[i + 1] = 210; leer.daten[i + 2] = 195; }
    for (let y = 0; y < 800; y++) {
      const x = Math.round(20 + y * 0.06);
      for (const dx of [0, 1]) leer.daten.fill(60, (y * 600 + x + dx) * 4, (y * 600 + x + dx) * 4 + 3);
    }
    const { befund } = seiteAufbereiten(leer, { farbig: false });
    expect(befund.schraeg).toBe(0);
    expect(befund.leer).toBe(true);
  });

  it("hält eine dunkle Tafel auf Papier nicht für einen Einband", () => {
    const tafel = (rand: number) => {
      const breite = 600, hoehe = 800, daten = new Uint8ClampedArray(breite * hoehe * 4);
      for (let y = 0; y < hoehe; y++) for (let x = 0; x < breite; x++) {
        const papier = x < rand || x >= breite - rand || y < rand || y >= hoehe - rand;
        const v = papier ? 175 : 45 + ((x * 7 + y * 13) % 50);
        daten.set([v, v * 0.92, v * 0.8, 255], (y * breite + x) * 4);
      }
      return { breite, hoehe, daten };
    };
    const { bild, befund } = seiteAufbereiten(tafel(50), { farbig: false });
    expect(befund.dunkel).toBe(false);
    expect(hell(bild, 300, 25)).toBeGreaterThan(245);
    expect(seiteAufbereiten(tafel(0), { farbig: false }).befund.dunkel).toBe(true);
  });

  it("Textseite bleibt grau, eine farbige Tafel mit Bildunterschrift bleibt farbig", () => {
    const text = textseite();
    expect(farbAnteil(text)).toBeLessThan(FARB_GRENZE / 3);
    expect(seiteAufbereiten(text, { farbig: false }).befund.farbig).toBe(false);
    // Uniformtafel: rote Jacke, grüne Hose auf vergilbtem Papier, nur ein
    // kleiner Teil der Seite; darunter weiter Textzeilen.
    const tafel = textseite();
    for (let y = 150; y < 260; y++) for (let x = 250; x < 330; x++) {
      const i = (y * tafel.breite + x) * 4;
      const [r, g, b] = y < 210 ? [170, 50, 40] : [60, 110, 60];
      tafel.daten[i] = r; tafel.daten[i + 1] = g; tafel.daten[i + 2] = b;
    }
    expect(farbAnteil(tafel)).toBeGreaterThan(FARB_GRENZE);
    const { bild, befund } = seiteAufbereiten(tafel, { farbig: false });
    expect(befund.farbig).toBe(true);
    const i = (180 * bild.breite + 290) * 4;
    expect(bild.daten[i] - bild.daten[i + 1]).toBeGreaterThan(60); // noch rot
  });

  it("unterscheidet scharf und unscharf", () => {
    const scharf = textseite();
    const weich = textseite(600, 800, { weich: true });
    aufbereiten(scharf, { farbig: false });
    aufbereiten(weich, { farbig: false });
    expect(schaerfeMessen(scharf).text).toBeGreaterThan(schaerfeMessen(weich).text * 1.5);
  });
});

describe("Qualitätsprüfung", () => {
  const befund = (b: Partial<Befund>): Befund => ({ dunkel: false, leer: false, tinte: 0.1, schaerfe: 4200, schraeg: 0, quer: false, zeilen: 5, bildseite: false, ...b });

  it("gute Textseite", () => {
    expect(seitePruefen(befund({ lesbarkeit: 80 }))).toEqual({ art: "gut", gruende: [], textseite: true });
  });

  it("Textseite ohne Lesbarkeit: keine Warnung aus der Bildschärfe allein", () => {
    expect(seitePruefen(befund({ schaerfe: 2200 })).art).toBe("gut");
  });

  it("Bildtafeln: an den schärfsten Stellen gemessen, mit eigener Grenze", () => {
    // Scharfe Tafel mit Unterschrift: glatte Farbflächen drücken den Textwert, die Spitze ist hoch.
    expect(seitePruefen(befund({ bildseite: true, schaerfe: 2600, schaerfeBild: 3400, schaerfeFelder: 120 })).gruende).toEqual([]);
    // Verwackelte Tafel (Stein S. 72): auch ohne Zeilen erkannt.
    expect(seitePruefen(befund({ bildseite: true, zeilen: 0.5, schaerfe: 280, schaerfeBild: 520, schaerfeFelder: 74 })).gruende).toEqual(["unscharf"]);
    // Weiche Bleistiftzeichnung oder Foto, scharf fotografiert: keine Warnung.
    expect(seitePruefen(befund({ bildseite: true, zeilen: 0.5, schaerfe: 400, schaerfeBild: 690, schaerfeFelder: 112 })).gruende).toEqual([]);
    expect(seitePruefen(befund({ bildseite: true, schaerfe: 900, schaerfeBild: 1540, schaerfeFelder: 236 })).gruende).toEqual([]);
    // Ältere Aufnahme ohne feldweise Messung: keine Warnung für Bildseiten.
    expect(seitePruefen(befund({ bildseite: true, schaerfe: 300 })).gruende).toEqual([]);
  });

  it("Karten und Abbildungen: keine Zeilen, also keine Textseite", () => {
    expect(seitePruefen(befund({ zeilen: 0.8, schaerfe: 2000, lesbarkeit: 20 }))).toEqual({ art: "gut", gruende: [], textseite: false });
  });

  it("leere Seite bleibt, ist aber als leer markiert", () => {
    expect(seitePruefen(befund({ leer: true, tinte: 0.001, zeilen: 0 })).art).toBe("leer");
  });

  it("Textseiten: Lesbarkeit geht der Bildschärfe vor", () => {
    // Verwackelt, obwohl die Bildmessung scharf sagt.
    expect(seitePruefen(befund({ schaerfe: 5200, lesbarkeit: 23 })).gruende).toEqual(["unscharf"]);
    // Scharf gelesen, obwohl die Bildmessung (kleine Schrift, Rauschen) unscharf sagt.
    expect(seitePruefen(befund({ schaerfe: 2900, lesbarkeit: 78 })).gruende).toEqual([]);
    // Zu wenig Text zum Urteilen: keine Warnung.
    expect(seitePruefen(befund({ schaerfe: 2900, lesbarkeit: null })).gruende).toEqual([]);
  });

  it("Handy und Rechner urteilen gleich: nur nach dem Befund der Aufnahme", () => {
    expect(pruefungFuer(befund({ lesbarkeit: 20 }))?.gruende).toEqual(["unscharf"]);
    expect(pruefungFuer(undefined)).toBeNull();
  });
});

describe("Lesbarkeit", () => {
  const w = (text: string, sicherheit: number) => ({ text, sicherheit });

  it("zählt nur Wörter aus drei Zeichen mit Buchstaben", () => {
    const woerter = [...Array.from({ length: 15 }, () => w("Bataillon", 80)), w("a", 0), w("12", 0), w("...", 0)];
    expect(lesbarkeit(woerter)).toBe(80);
  });

  it("sagt bei zu wenig Wörtern nichts", () => {
    expect(lesbarkeit(Array.from({ length: 14 }, () => w("Wiesbaden", 20)))).toBeNull();
  });

  it("volle Seite ohne lesbare Wörter ist unscharf, kurze Seite sagt nichts", () => {
    const kurz = (zahl: number, sicherheit: number) => Array.from({ length: zahl }, () => w("Wiesbaden", sicherheit));
    expect(lesbarkeitOhneText(kurz(13, 80), 0.07, 3000)).toBe(0);
    expect(lesbarkeitOhneText(kurz(12, 80), 0.008, 3000)).toBeNull();
    expect(lesbarkeitOhneText(kurz(3, 20), 0.001, 3000)).toBeNull();
    // Eine gestochen scharfe Zeichnung, in der die Erkennung nichts findet.
    expect(lesbarkeitOhneText([], 0.09, 6500)).toBeNull();
  });

  it("wenige unsichere Bruchstücke heissen unscharf, auch bei wenig Tinte", () => {
    expect(lesbarkeitOhneText(Array.from({ length: 9 }, () => w("Wiesbaden", 22)), 0.01, 3000)).toBe(22);
  });

    it("der schlechtere Streifen zählt; quer klar heisst Tabelle", () => {
    expect(streifenLesbarkeit([82, 31])).toBe(31);
    expect(streifenLesbarkeit([null, 77])).toBe(77);
    expect(streifenLesbarkeit([null, null])).toBeNull();
    // Quer gedruckte Tabelle: aufrecht Bruchstücke, gedreht klar.
    expect(streifenLesbarkeit([12, 17], [[9, 12], [81, 51]])).toBe(51);
    // Verwackelt: auch gedreht nur mittelmässig – bleibt unscharf.
    expect(streifenLesbarkeit([14, 16], [[14, 16], [56, 62]])).toBe(14);
  });
});

describe("Seite im Schatten", () => {
  // Textseite, deren linke 40 % im warmen Schatten liegen (weicher Übergang),
  // optional mit dunkler Unterlage ringsum.
  function schattenseite(w: number, h: number, rahmen = 0): Pixel {
    const daten = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (x < rahmen || y < rahmen || x >= w - rahmen || y >= h - rahmen) { daten.set([36, 40, 64, 255], i); continue; }
      const s = 1 / (1 + Math.exp((x / w - 0.4) * 14));
      const schrift = y % 24 < 6 && (x * 7 + ((y / 24) | 0) * 13) % 37 < 25 && x > w * 0.12 && x < w * 0.88 && y > h * 0.1 && y < h * 0.9;
      const v = schrift ? 35 : 238;
      daten.set([v * (1 - 0.22 * s), v * 0.97 * (1 - 0.33 * s), v * 0.9 * (1 - 0.46 * s), 255], i);
    }
    return { breite: w, hoehe: h, daten };
  }

  it("zählt den Farbstich des Lichts nicht als Farbe", () => {
    expect(farbAnteil(schattenseite(600, 800))).toBeLessThan(FARB_GRENZE);
  });

  it("weisst die Seite auch im Schatten, statt sie als Bildseite farbig zu lassen", () => {
    const { bild, befund } = seiteAufbereiten(schattenseite(600, 800), { farbig: false });
    expect(befund.bildseite).toBe(false);
    for (const x of [40, 300, 560]) {
      const i = (410 * bild.breite + x) * 4; // zwischen zwei Zeilen: Papier
      expect(bild.daten[i]).toBeGreaterThan(240);
      expect(bild.daten[i]).toBe(bild.daten[i + 2]);
    }
  });

  it("entfernt die dunkle Unterlage rings um das Blatt", () => {
    const { bild } = seiteAufbereiten(schattenseite(600, 800, 12), { farbig: false });
    for (const [x, y] of [[3, 400], [596, 400], [300, 3], [300, 796], [3, 3], [596, 796]]) {
      expect(bild.daten[(y * bild.breite + x) * 4]).toBeGreaterThan(200);
    }
  });
});

describe("Textseite mit Farbe und Abbildung", () => {
  // Dunstiges Foto einer Seite: Papier grau (200), Schrift dunkelgrau, eine
  // rote Überschrift, unten ein Schwarzweissfoto mit hellem Himmel.
  function seite(w = 600, h = 800): Pixel {
    const daten = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      let f: [number, number, number] = [200, 200, 198];
      const imText = x > 70 && x < 530 && y > 150 && y < 440;
      if (imText && y % 24 < 6 && (x * 7 + ((y / 24) | 0) * 13) % 37 < 25) f = [70, 70, 70];
      if (x > 70 && x < 420 && y > 60 && y < 110) f = [185, 60, 55]; // rote Überschrift
      if (x > 70 && x < 530 && y > 480 && y < 740) {
        // Foto: oben heller, glatter Himmel, unten Gebäude in Mitteltönen
        const g = y < 580 ? 150 : 60 + ((x * 5 + y * 3) % 90);
        f = [g, g, g];
      }
      daten.set([...f, 255], i);
    }
    return { breite: w, hoehe: h, daten };
  }

  it("weisst das Papier, behält die Farbe der Überschrift und lässt das Foto, wie es ist", () => {
    const { bild, befund } = seiteAufbereiten(seite(), { farbig: false, nichtVierteln: true });
    const an = (x: number, y: number) => Array.from(bild.daten.subarray((y * bild.breite + x) * 4, (y * bild.breite + x) * 4 + 3));
    expect(befund.farbig).toBe(true);
    // Papier neben dem Text und am Rand: weiss
    for (const [x, y] of [[30, 300], [570, 300], [300, 30]]) expect(Math.min(...an(x, y))).toBeGreaterThan(245);
    // Überschrift: rot geblieben
    const [r, g, b] = an(200, 85);
    expect(r - g).toBeGreaterThan(60);
    expect(r - b).toBeGreaterThan(60);
    // Himmel des Fotos: nicht weiss gewaschen
    const himmel = an(300, 530);
    expect(Math.max(...himmel)).toBeLessThan(215);
    expect(Math.max(...himmel)).toBeGreaterThan(120);
  });

  it("weisst einen Schatten in der Ecke, der an keine Abbildung grenzt", () => {
    const s = seite();
    // Weicher Schatten oben links (Ecke am Bund): Papier bis 140 abgedunkelt, ohne Tinte.
    for (let y = 0; y < 140; y++) for (let x = 0; x < 140; x++) {
      const t = Math.max(0, 1 - Math.hypot(x, y) / 140);
      const g = 200 - 60 * t;
      s.daten.set([g, g, g * 0.99], (y * s.breite + x) * 4);
    }
    const { bild } = seiteAufbereiten(s, { farbig: false, nichtVierteln: true });
    const an = (x: number, y: number) => Array.from(bild.daten.subarray((y * bild.breite + x) * 4, (y * bild.breite + x) * 4 + 3));
    for (const [x, y] of [[50, 50], [80, 30], [30, 90]]) expect(Math.min(...an(x, y))).toBeGreaterThan(235);
    // Der Himmel des Fotos grenzt an dessen dunkle Teile und bleibt.
    expect(Math.max(...an(300, 530))).toBeLessThan(215);
  });

  it("weisst einen Schatten, der vom Rand bis an eine farbige Abbildung reicht", () => {
    const s = seite();
    for (let y = 460; y < 800; y++) for (let x = 0; x < 600; x++) {
      const t = Math.min(1, (y - 460) / 80) * Math.min(1, Math.max(0, (x - 440) / 90));
      const g = 60 + ((x * 5 + y * 3) % 90);
      const imBild = x > 120 && x < 530 && y > 480 && y < 740;
      s.daten.set(imBild ? [g, g * 0.6, 40] : [200 - 60 * t, 200 - 60 * t, 198 - 60 * t], (y * s.breite + x) * 4);
    }
    const { bild } = seiteAufbereiten(s, { farbig: false, nichtVierteln: true });
    const wert = (x: number, y: number) => bild.daten[(y * bild.breite + x) * 4 + 1];
    for (const [x, y] of [[560, 560], [565, 620], [560, 700]]) expect(wert(x, y)).toBeGreaterThan(235);
    expect(wert(300, 600)).toBeLessThan(150);
  });

  it("behält den Ton einer blassen Abbildung, die so hell wie Papier ist, nicht aber den eines Lichtscheins", () => {
    const mit = (ton: (x: number, y: number) => number) => {
      const s = seite();
      for (let y = 470; y < 750; y++) for (let x = 0; x < 600; x++) {
        const t = ton(x, y);
        s.daten.set([200, 200 - t * 0.2, 198 - t, 255], (y * s.breite + x) * 4);
      }
      const { bild } = seiteAufbereiten(s, { farbig: false, nichtVierteln: true });
      const i = (610 * bild.breite + 300) * 4;
      return bild.daten[i] - bild.daten[i + 2];
    };
    expect(mit((x, y) => (x > 150 && x < 450 && y > 530 && y < 690 ? 45 : 0))).toBeGreaterThan(15);
    expect(mit((x, y) => 45 * Math.max(0, 1 - Math.hypot((x - 300) / 260, (y - 610) / 140)))).toBeLessThan(15);
  });

  it("lässt eine glatte graue Fläche wie eine Steinwand dunkel, aber keine getönte Tabellenzeile", () => {
    const mit = (hoehe: number) => {
      const s = seite();
      for (let y = 470; y < 750; y++) for (let x = 0; x < 600; x++) {
        const g = x > 150 && x < 450 && y > 520 && y < 520 + hoehe ? 160 : 200;
        s.daten.set([g, g, g - 2], (y * s.breite + x) * 4);
      }
      const { bild } = seiteAufbereiten(s, { farbig: false, nichtVierteln: true });
      return bild.daten[(Math.round(520 + hoehe / 2) * bild.breite + 300) * 4];
    };
    expect(mit(180)).toBeLessThan(220);
    expect(mit(60)).toBeGreaterThan(235);
  });

  it("lässt einem Foto auf einer grauen Textseite seine Grautöne", () => {
    const s = seite();
    // Ohne die rote Überschrift bleibt die Seite grau.
    for (let y = 60; y < 110; y++) for (let x = 70; x < 420; x++) s.daten.set([200, 200, 198], (y * s.breite + x) * 4);
    // Ein heller Kopf im Foto, fast so hell wie das Papier.
    for (let y = 600; y < 720; y++) for (let x = 100; x < 500; x++) {
      const g = 150 + 45 * Math.sin(x / 40) * Math.cos(y / 30);
      s.daten.set([g, g, g], (y * s.breite + x) * 4);
    }
    const { bild, befund } = seiteAufbereiten(s, { farbig: false, nichtVierteln: true });
    expect(befund.farbig).toBe(false);
    const toene = new Set<number>();
    for (let y = 600; y < 720; y += 3) for (let x = 100; x < 500; x += 3) toene.add(bild.daten[(y * bild.breite + x) * 4] >> 4);
    // Mitteltöne statt nur Schwarz und Weiss.
    expect(toene.size).toBeGreaterThan(5);
    let weiss = 0, n = 0;
    for (let y = 600; y < 720; y += 3) for (let x = 100; x < 500; x += 3, n++) if (bild.daten[(y * bild.breite + x) * 4] > 245) weiss++;
    expect(weiss / n).toBeLessThan(0.1);
    expect(hell(bild, 30, 300)).toBeGreaterThan(245);
  });

  it("hält einen Rückumschlag mit weisser Schrift auf grauem Grund nicht für Papier", () => {
    const w = 600, h = 800, daten = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const schrift = x > 80 && x < 520 && y > 100 && y < 600 && y % 24 < 7 && (x * 7 + ((y / 24) | 0) * 13) % 37 < 25;
      const rand = x < 12 || y < 12 || x >= w - 12 || y >= h - 12;
      daten.set(rand ? [235, 235, 232, 255] : schrift ? [240, 240, 235, 255] : [120, 125, 122, 255], (y * w + x) * 4);
    }
    const { bild, befund } = seiteAufbereiten({ breite: w, hoehe: h, daten }, { farbig: false, nichtVierteln: true });
    expect(befund.bildseite).toBe(true);
    const grund = bild.daten[(700 * bild.breite + 300) * 4];
    expect(grund).toBeLessThan(200); // der graue Grund ist nicht weiss geworden
    expect(seitePruefen(befund).textseite).toBe(false); // eine Bildseite, keine Textseite
  });

  it("schneidet den schwarzen Balken unter einem Einband ab", () => {
    const w = 400, h = 500, daten = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      daten.set(y >= 480 ? [4, 4, 6, 255] : [150 + (x % 60), 110, 70, 255], (y * w + x) * 4);
    }
    const aus = schwarzenRandAbschneiden({ breite: w, hoehe: h, daten });
    expect(aus.hoehe).toBe(480);
    expect(aus.breite).toBe(400);
    // Ein Bild ohne schwarzen Rand bleibt, wie es ist – auch ein fast ganz dunkles nur bis 8 %.
    expect(schwarzenRandAbschneiden(aus)).toBe(aus);
    const nacht = { breite: 100, hoehe: 100, daten: new Uint8ClampedArray(100 * 100 * 4) };
    expect(schwarzenRandAbschneiden(nacht).hoehe).toBeGreaterThanOrEqual(84);
  });
});

/**
 * Eine Abbildung mit heller, glatter Fläche: dunkler Grund mit einem hellen
 * „Pergament“ darin, darauf eine Reihe dunkler „Siegel“ – über und unter
 * dem Bild zwei Zeilen Text. Das Pergament ist fast so hell wie das Papier.
 */
function seiteMitPergament(): Pixel {
  const breite = 600, hoehe = 800;
  const d = new Uint8ClampedArray(breite * hoehe * 4);
  for (let y = 0; y < hoehe; y++) for (let x = 0; x < breite; x++) {
    let r = 225, g = 222, b = 212;
    const imBild = x >= 80 && x < 520 && y >= 180 && y < 700;
    if (imBild) {
      r = 60; g = 55; b = 50;
      const pergament = x >= 120 && x < 480 && y >= 220 && y < 660;
      if (pergament) {
        r = 205; g = 190; b = 150;
        // Siegel in zwei senkrechten Reihen.
        for (const sx of [170, 430]) for (let sy = 260; sy < 640; sy += 60) {
          if ((x - sx) ** 2 + (y - sy) ** 2 < 18 ** 2) { r = 110; g = 50; b = 40; }
        }
      }
    } else if ((y >= 80 && y < 92) || (y >= 110 && y < 122) || (y >= 730 && y < 742)) {
      if (x > 60 && x < 540 && (x - 60) % 40 < 32) { r = g = b = 50; }
    }
    const i = (y * breite + x) * 4;
    d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255;
  }
  return { breite, hoehe, daten: d };
}

describe("Aufbereitung: Abbildungen", () => {
  it("wäscht die helle Fläche einer Abbildung nicht weiss", () => {
    const b = seiteMitPergament();
    aufbereiten(b, { farbig: true });
    const i = (440 * b.breite + 300) * 4;
    // Das Pergament zwischen den Siegeln behält seine Farbe.
    expect(b.daten[i]).toBeLessThan(250);
    expect(b.daten[i] - b.daten[i + 2]).toBeGreaterThan(25);
    // Papier neben dem Text wird weiss.
    expect(hell(b, 30, 30)).toBeGreaterThan(245);
  });

  it("dreht eine Seite nicht nach den Linien einer Abbildung", () => {
    const { befund } = seiteAufbereiten(seiteMitPergament(), { farbig: false });
    expect(befund.quer).toBe(false);
    expect(Math.abs(befund.schraeg)).toBeLessThan(1);
  });
});

/** Ein Gemälde über die ganze Seite: links ein glatter, dunkler Grund, rechts ein unruhiges, buntes Bild. */
function gemaeldeBisZumRand(): Pixel {
  const breite = 600, hoehe = 800;
  const d = new Uint8ClampedArray(breite * hoehe * 4);
  let z = 7;
  const zufall = () => { z = (z * 1103515245 + 12345) & 0x7fffffff; return z / 0x7fffffff; };
  for (let y = 0; y < hoehe; y++) for (let x = 0; x < breite; x++) {
    let r = 120, g = 100, b = 80;
    if (x >= 90) {
      const v = zufall();
      r = 60 + v * 180; g = 50 + zufall() * 150; b = 40 + zufall() * 120;
    }
    const i = (y * breite + x) * 4;
    d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255;
  }
  return { breite, hoehe, daten: d };
}

describe("Aufbereitung: Vollbild und Buchschnitt", () => {
  it("lässt den glatten Grund eines Gemäldes bis zum Rand stehen", () => {
    const b = gemaeldeBisZumRand();
    aufbereiten(b, { farbig: true });
    expect(hell(b, 40, 400)).toBeLessThan(200);
  });

  it("entfernt Striche des Buchschnitts hinter einem Streifen Papier, nicht aber Schrift am Rand", () => {
    const breite = 600, hoehe = 800;
    const d = new Uint8ClampedArray(breite * hoehe * 4).fill(255);
    const malen = (x0: number, y0: number, x1: number, y1: number) => {
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * breite + x) * 4; d[i] = d[i + 1] = d[i + 2] = 20; }
    };
    // Schnitt: kurze Striche übereinander, mit Papier zwischen ihnen und dem Rand.
    for (let y = 200; y < 600; y += 20) malen(570, y, 575, y + 12);
    // Text, der dicht am linken Rand beginnt.
    for (let y = 100; y < 700; y += 24) for (let x = 12; x < 200; x += 11) malen(x, y, x + 8, y + 12);
    const b = { breite, hoehe, daten: d };
    randSaeubern(b);
    expect(hell(b, 572, 205)).toBeGreaterThan(200);
    expect(hell(b, 15, 105)).toBeLessThan(100);
  });

  it("lässt eine Abbildung, die an den Rand stösst, ohne Zacken stehen", () => {
    const breite = 600, hoehe = 800;
    const d = new Uint8ClampedArray(breite * hoehe * 4).fill(255);
    const malen = (x0: number, y0: number, x1: number, y1: number, v: number) => {
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * breite + x) * 4; d[i] = d[i + 1] = d[i + 2] = v; }
    };
    // Unterlage als schmaler Rahmen rund um das Blatt.
    malen(0, 0, breite, 6, 20); malen(0, hoehe - 6, breite, hoehe, 20);
    malen(0, 0, 6, hoehe, 20); malen(breite - 6, 0, breite, hoehe, 20);
    // Abbildung bis an den linken Rand, mit hellen Stellen nahe am Rand.
    malen(0, 200, 300, 500, 40);
    for (let y = 220; y < 480; y += 40) malen(24, y, 32, y + 8, 240);
    const b = { breite, hoehe, daten: d };
    randSaeubern(b);
    expect(hell(b, 10, 223)).toBeLessThan(100);
    expect(hell(b, 2, 100)).toBeGreaterThan(200);
  });

  it("übermalt in einer geschützten Abbildung nichts", () => {
    const breite = 600, hoehe = 800;
    const d = new Uint8ClampedArray(breite * hoehe * 4).fill(255);
    for (let y = 0; y < hoehe; y++) for (let x = 0; x < 20; x++) { const i = (y * breite + x) * 4; d[i] = d[i + 1] = d[i + 2] = 20; }
    const b = { breite, hoehe, daten: d };
    // Rechts der Schnitt als dünne Linie, die in einem Bildrechteck liegt.
    for (let y = 100; y < 700; y++) for (let x = 590; x < 595; x++) { const i = (y * breite + x) * 4; d[i] = d[i + 1] = d[i + 2] = 20; }
    randSaeubern(b, 0.06, [{ x0: 0, y0: 300, x1: 100, y1: 500 }, { x0: 400, y0: 0, x1: 599, y1: 799 }]);
    expect(hell(b, 10, 400)).toBeLessThan(100);
    expect(hell(b, 10, 100)).toBeGreaterThan(200);
    expect(hell(b, 592, 400)).toBeGreaterThan(200);
  });
});

describe("Abbildungen bis an den Seitenrand", () => {
  /** Weisse Seite mit einem gemusterten Bild von x = 0 bis 500 und glattem Buchschnitt rechts neben einem zweiten. */
  function seiteMitBildern(faerben: (v: number) => [number, number, number]): Pixel {
    const breite = 1000, hoehe = 1500, daten = new Uint8ClampedArray(breite * hoehe * 4).fill(255);
    for (let y = 300; y < 900; y++) for (let x = 0; x < breite; x++) {
      const muster = ((x >> 3) * 7 + (y >> 3) * 13) % 17;
      if (x < 500) daten.set([...faerben(90 + muster * 8), 255], (y * breite + x) * 4);
      else if (x >= 600 && x < 950) daten.set([...faerben(90 + muster * 8), 255], (y * breite + x) * 4);
      else if (x >= 950) daten.set([190, 190, 190, 255], (y * breite + x) * 4);
    }
    return { breite, hoehe, daten };
  }
  const grau = (v: number): [number, number, number] => [v, v, v];

  it("führt ein Rechteck bis an die Bildkante, aber nicht über Papier oder den Buchschnitt", () => {
    const [links, rechts] = abbildungenBisKante(seiteMitBildern(grau), [{ x0: 120, y0: 330, x1: 460, y1: 860 }, { x0: 640, y0: 330, x1: 920, y1: 860 }]);
    expect(links.x0).toBe(0);
    expect(Math.abs(links.x1 - 500)).toBeLessThan(6);
    expect(Math.abs(links.y0 - 300)).toBeLessThan(6);
    expect(Math.abs(rechts.x0 - 600)).toBeLessThan(6);
    expect(Math.abs(rechts.x1 - 950)).toBeLessThan(6);
  });

  it("erkennt matte Farben einer Abbildung, ein Schwarzweissbild aber nicht als farbig", () => {
    const wo = [{ x0: 0, y0: 300, x1: 499, y1: 899 }];
    expect(farbigeAbbildung(seiteMitBildern(grau), wo)).toBe(false);
    expect(farbigeAbbildung(seiteMitBildern((v) => (v > 150 ? [v + 10, v, v - 16] : [v - 12, v, v + 10])), wo)).toBe(true);
    expect(farbigeAbbildung(seiteMitBildern(grau), [])).toBe(false);
  });
});

describe("Schatten am Rand", () => {
  type Flaeche = [x0: number, y0: number, x1: number, y1: number, wert: number];
  const weisseSeite = (...flaechen: Flaeche[]): Pixel => {
    const breite = 1000, hoehe = 1500, daten = new Uint8ClampedArray(breite * hoehe * 4).fill(255);
    for (const [x0, y0, x1, y1, v] of flaechen) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) daten.fill(v, (y * breite + x) * 4, (y * breite + x) * 4 + 3);
    return { breite, hoehe, daten };
  };
  /** Zeilen aus Buchstaben von 12 Punkten Breite, dicht untereinander. */
  const text = (links: number): Flaeche[] => {
    const aus: Flaeche[] = [];
    for (let y = 100; y < 1400; y += 26) for (let x = links; x < 900; x += 16) aus.push([x, y, x + 11, y + 20, 30]);
    return aus;
  };
  const schwarze = (b: Pixel) => { let n = 0; for (let i = 0; i < b.daten.length; i += 4) if (b.daten[i] < 80) n++; return n; };

  it("weisst die Falte am Bund, auch mit dunklem Kern und Papier dahinter", () => {
    const b = weisseSeite([940, 0, 985, 1500, 170], [955, 200, 965, 1300, 40], ...text(200));
    const vorher = schwarze(weisseSeite(...text(200)));
    randSchattenWeissen(b);
    for (const y of [20, 750, 1480]) for (const x of [945, 960, 980]) expect(hell(b, x, y)).toBe(255);
    expect(schwarze(b)).toBe(vorher);
  });

  it("weisst die lange graue Kante der Nachbarseite", () => {
    const b = weisseSeite([960, 0, 966, 1500, 160], ...text(200));
    randSchattenWeissen(b);
    expect(hell(b, 963, 750)).toBe(255);
  });

  it("lässt eng gesetzte Zeilen stehen, die nah am Falz beginnen, auch mit Schatten davor", () => {
    for (const schatten of [[], [[30, 0, 70, 1500, 180]]] as Flaeche[][]) {
      const b = weisseSeite(...schatten, ...text(70));
      const vorher = schwarze(b);
      randSchattenWeissen(b);
      expect(schwarze(b)).toBe(vorher);
      if (schatten.length) expect(hell(b, 45, 750)).toBe(255);
    }
  });

  it("weisst einen weichen Fleck am Rand, aber keine Seitenzahl daneben", () => {
    const b = weisseSeite([0, 600, 90, 800, 190], [60, 1420, 75, 1445, 30]);
    randSchattenWeissen(b);
    expect(hell(b, 40, 700)).toBe(255);
    expect(hell(b, 65, 1430)).toBe(30);
  });

  it("schneidet auf einer Bildseite nichts von der Abbildung ab", () => {
    const b = weisseSeite([80, 100, 900, 1200, 150], [100, 400, 300, 800, 250], [985, 0, 1000, 1500, 120]);
    randSchattenWeissen(b, [], true);
    expect(hell(b, 85, 600)).toBe(150);
    expect(hell(b, 992, 600)).toBe(255);
  });

  it("lässt die schräge Linie einer Zeichnung nah am Rand stehen, auch neben einem Schatten", () => {
    const linie = Array.from({ length: 1200 }, (_, i): Flaeche => [50 + Math.round(i / 40), 150 + i, 54 + Math.round(i / 40), 151 + i, 30]);
    const b = weisseSeite(...linie, [970, 0, 1000, 1500, 170]);
    const vorher = schwarze(b);
    randSchattenWeissen(b);
    expect(schwarze(b)).toBe(vorher);
    expect(hell(b, 985, 750)).toBe(255);
  });

  it("weisst Striche vom Buchschnitt mit, wenn neben ihnen kein Wort steht", () => {
    const striche = Array.from({ length: 6 }, (_, i): Flaeche => [962, 150 + i * 220, 985, 156 + i * 220, 40]);
    const b = weisseSeite([950, 0, 990, 1500, 180], ...striche, ...text(200).filter(([x]) => x < 800));
    randSchattenWeissen(b);
    for (const [, y] of striche) expect(hell(b, 970, y + 3)).toBe(255);
  });

  it("dreht eine Seite nicht nach den Säulen in einer Abbildung", () => {
    const b = weisseSeite(...[60, 80, 100, 890, 910, 930, 950].map((x): Flaeche => [x, 100, x + 4, 1350, 40]));
    let z = 7;
    const zufall = () => { z = (z * 1103515245 + 12345) & 0x7fffffff; return z / 0x7fffffff; };
    const steine = Array.from({ length: 20 * 40 }, () => zufall() > 0.25);
    for (let y = 150; y < 1100; y++) for (let x = 150; x < 850; x++) {
      const saeule = Math.floor((x - 134) / 36), hoch = y + saeule * 31;
      const stein = (x - 134) % 36 < 16 && hoch % 60 < 50 && steine[saeule * 40 + Math.floor(hoch / 60)];
      const v = stein ? 30 : 120 + 30 * Math.sin(x / 90 + y / 140) + (zufall() - 0.5) * 30;
      b.daten.fill(v, (y * 1000 + x) * 4, (y * 1000 + x) * 4 + 3);
    }
    const { bild, befund } = seiteAufbereiten(b, { farbig: false });
    expect(befund.quer).toBe(false);
    expect(bild.breite).toBeLessThan(bild.hoehe);
  });

  it("dreht eine Zeichnung mit vielen senkrechten Linien nicht um 90°", () => {
    const b = weisseSeite(
      ...[250, 420, 640, 860].map((x, i): Flaeche => [x, 150, x + 14, 1050 - (i % 4) * 90, 40]),
      ...Array.from({ length: 4 }, (_, z) => Array.from({ length: 30 }, (_, x): Flaeche => [250 + x * 17, 1200 + z * 32, 261 + x * 17, 1218 + z * 32, 40])).flat(),
    );
    const { bild, befund } = seiteAufbereiten(b, { farbig: false });
    expect(befund.quer).toBe(false);
    expect(bild.breite).toBeLessThan(bild.hoehe);
  });
});
