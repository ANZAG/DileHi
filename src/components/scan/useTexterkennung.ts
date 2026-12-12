import { useEffect, useRef, useState } from "react";
import { ausrichtungFinden, erkennenMitGegenprobe, LESER, schriftErkennen, type Schrift } from "@/lib/scan/ocr";
import { zweifelhafteWoerter } from "@/lib/scan/korrektur";
import { dateiLaden, textLaden, textLoeschen, textSpeichern, type Sitzung } from "@/lib/scan/speicher";
import { seitenInReihenfolge } from "@/lib/scan/abschluss";

/**
 * Liest im Hintergrund eine Seite nach der anderen, während weiter gescannt
 * wird. Was schon gelesen ist, steht im Zwischenspeicher und wird nach einem
 * Neuladen nicht noch einmal gelesen.
 *
 * Bei „Schrift: automatisch“ entscheidet die erste Seite für das ganze Buch.
 */

export type OcrZustand =
  | { zustand: "wartet" }
  /** Liest der Server nach dem Hochladen (Sitzung.textNachts). */
  | { zustand: "nachts" }
  | { zustand: "liest" }
  | { zustand: "fertig"; sicherheit: number; schrift: Schrift; woerter: number; zweifelhaft: number }
  | { zustand: "fehler"; fehler: string };

/**
 * `onKopfstand`: Eine Seite steht auf dem Kopf (oder quer) – die Aufnahme
 * soll um `grad` gedreht neu verarbeitet werden. Gefragt wird je Aufnahme
 * nur einmal (Aufnahme.ausgerichtet).
 *
 * `nurVorne`: nur so viele Seiten vorne lesen – den Rest liest später der
 * Server. Diese Seiten stehen auf „nachts“ und zählen nicht als offen.
 *
 * `pausiert`: keine neue Seite anfangen (eine angefangene liest zu Ende).
 * Am Handy, solange die Kamera offen ist: Dort teilen sich Kamera und
 * Texterkennung Rechenzeit und Speicher, und Safari lädt die Seite neu,
 * wenn es zu viel wird.
 *
 * `laden`: holt das Bild einer Seite (Vorgabe: aus dem Zwischenspeicher).
 */
export function useTexterkennung(
  sitzung: Sitzung | null,
  onSchrift: (s: Schrift) => void,
  onKopfstand?: (aufnahmeId: string, grad: 90 | 180 | 270) => void,
  pausiert = false,
  nurVorne?: number,
  laden: (bildId: string) => Promise<Blob | undefined> = dateiLaden
) {
  const [stand, setStand] = useState<Record<string, OcrZustand>>({});
  /**
   * Welche Seite gerade auf welchem Leser liegt (lib/scan/ocr.ts, LESER).
   * Solange die Schrift des Buches nicht feststeht, liest nur einer – die
   * erste Seite entscheidet sie für alle.
   */
  const inArbeit = useRef(new Map<string, number>());
  const aktuell = useRef(sitzung);
  aktuell.current = sitzung;
  const [runde, setRunde] = useState(0);

  const seiten = sitzung ? seitenInReihenfolge(sitzung) : [];
  const schrift: Schrift | null =
    sitzung?.schriftWahl && sitzung.schriftWahl !== "auto" ? sitzung.schriftWahl : sitzung?.schrift ?? null;

  useEffect(() => {
    if (!sitzung || pausiert) return;
    const zugleich = schrift ? LESER : 1;
    if (inArbeit.current.size >= zugleich) return;
    const naechste = seiten.find((s, i) =>
      (nurVorne === undefined || i < nurVorne) && !inArbeit.current.has(s.id) && (!stand[s.id] || stand[s.id].zustand === "wartet"));
    if (!naechste) return;
    const belegt = new Set(inArbeit.current.values());
    let platz = 0;
    while (belegt.has(platz)) platz++;
    inArbeit.current.set(naechste.id, platz);
    const setze = (z: OcrZustand) => setStand((alt) => ({ ...alt, [naechste.id]: z }));
    (async () => {
      try {
        const schon = await textLaden(naechste.id);
        // Antiqua und Fraktur gelten als dieselbe Wahl: Eine unsichere
        // Seite liest auch die andere (erkennenMitGegenprobe).
        const deutsch = (x: Schrift | null | undefined) => x === "antiqua" || x === "fraktur";
        const passt = !schrift || schon?.schrift === schrift || (deutsch(schon?.schrift) && deutsch(schrift));
        if (schon && passt && (!schon.bildId || schon.bildId === naechste.bildId)) {
          setze({ zustand: "fertig", sicherheit: schon.sicherheit, schrift: schon.schrift, woerter: schon.woerter?.length ?? 0, zweifelhaft: zweifelhafteWoerter(schon.woerter ?? []).length });
          return;
        }
        setze({ zustand: "liest" });
        const bild = await laden(naechste.bildId);
        if (!bild) throw new Error("Bild fehlt im Zwischenspeicher.");
        // Farbig gespeichert (Bildseite oder „Farbig“): zum Lesen grau und ausgeglichen.
        const b = naechste.befund;
        const lesen = { aufhellen: !!b && !!(b.farbig ?? b.bildseite) && !b.dunkel, platz };
        const ergebnis = schrift
          ? await erkennenMitGegenprobe(bild, naechste.breite, schrift, lesen)
          : await schriftErkennen(bild, naechste.breite, lesen);
        // Wurde die Seite unterdessen gedreht oder ersetzt, gehört das
        // Ergebnis zum alten Bild – dann verwerfen und neu lesen.
        const jetzt = aktuell.current ? seitenInReihenfolge(aktuell.current).find((x) => x.id === naechste.id) : undefined;
        if (!jetzt || jetzt.bildId !== naechste.bildId) {
          setze({ zustand: "wartet" });
          return;
        }
        if (!schrift) onSchrift(ergebnis.schrift);
        await textSpeichern(naechste.id, { ...ergebnis, bildId: naechste.bildId });
        setze({ zustand: "fertig", sicherheit: ergebnis.sicherheit, schrift: ergebnis.schrift, woerter: ergebnis.woerter.length, zweifelhaft: zweifelhafteWoerter(ergebnis.woerter).length });
        const aufnahme = sitzung.aufnahmen.find((a) => a.seiten.some((x) => x.id === naechste.id));
        if (onKopfstand && aufnahme && !aufnahme.ausgerichtet) {
          const grad = await ausrichtungFinden(bild, naechste.breite, naechste.hoehe, ergebnis, lesen);
          if (grad) onKopfstand(aufnahme.id, grad);
        }
      } catch (err) {
        setze({ zustand: "fehler", fehler: err instanceof Error ? err.message : String(err) });
      } finally {
        inArbeit.current.delete(naechste.id);
        setRunde((r) => r + 1);
      }
    })();
    // seiten ergibt sich aus sitzung; runde stösst die nächste Seite an.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sitzung, stand, runde, schrift, pausiert, nurVorne]);

  // Was schon gelesen ist, bleibt gelesen – auch hinter der Grenze.
  const anzeige: Record<string, OcrZustand> = { ...stand };
  let nachts = 0;
  for (const [i, s] of seiten.entries()) {
    const z = stand[s.id]?.zustand;
    if (nurVorne !== undefined && i >= nurVorne && (!z || z === "wartet")) {
      anzeige[s.id] = { zustand: "nachts" };
      nachts++;
    }
  }
  const offen = seiten.filter((s) => {
    const z = anzeige[s.id]?.zustand;
    return !z || z === "wartet" || z === "liest";
  }).length;

  /** Alle Seiten noch einmal lesen – etwa nach dem Wechsel der Schrift. */
  const alleNeu = async () => {
    for (const s of seiten) await textLoeschen(s.id);
    setStand(Object.fromEntries(seiten.map((s) => [s.id, { zustand: "wartet" } as OcrZustand])));
  };

  /** Eine Seite neu lesen, etwa nach neuem Zuschnitt oder nach einem Fehler. */
  const seiteNeu = async (seiteId: string) => {
    await textLoeschen(seiteId);
    setStand((alt) => ({ ...alt, [seiteId]: { zustand: "wartet" } }));
  };

  /** Nach dem Gegenlesen: wie viele zweifelhafte Wörter auf der Seite noch übrig sind. */
  const gegengelesen = (seiteId: string, zweifelhaft: number) =>
    setStand((alt) => {
      const z = alt[seiteId];
      return z?.zustand === "fertig" ? { ...alt, [seiteId]: { ...z, zweifelhaft } } : alt;
    });

  return { stand: anzeige, offen, nachts, alleNeu, seiteNeu, gegengelesen };
}
