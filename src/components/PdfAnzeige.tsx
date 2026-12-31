import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import workerAdresse from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import { Loader2, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ladeAusschnitt } from "@/lib/sharePointFiles";

/** Hier liegen Bildentpacker und Ersatzschriften (scripts/ocr-dateien.mjs). */
const HILFSDATEIEN = `${import.meta.env.BASE_URL}ocr/pdf/`;

/** Mehr Bildpunkte je Seite gibt ein iPhone nicht her; darüber bliebe sie weiß. */
const MAX_BILDPUNKTE = 8_000_000;

const STUFEN = [1, 1.5, 2, 3];

/** Ein PDF beim Server; die Größe sagt pdf.js, welche Ausschnitte es holen kann. */
export interface PdfDatei {
  adresse: string;
  groesse: number;
}

/**
 * Öffnet das PDF so, dass nur geladen wird, was gerade gebraucht wird: Ein Scan
 * hat bis zu 500 MB, gelesen werden meist wenige Seiten.
 */
async function oeffnen({ adresse, groesse }: PdfDatei, abgerissen: () => void) {
  // Die Fassung für ältere Browser, etwa Safari auf nicht mehr neuen iPhones.
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = workerAdresse;
  // Ausschnitte holen wir selbst: Mit der Adresse allein finge pdf.js an, die ganze Datei zu laden.
  const range = new pdfjs.PDFDataRangeTransport(groesse, null);
  range.requestDataRange = (von, bis) => {
    ladeAusschnitt(adresse, von, Math.min(bis, groesse) - 1)
      .then((teil) => teil.arrayBuffer())
      .then((daten) => range.onDataRange(von, new Uint8Array(daten)))
      .catch(abgerissen);
  };
  return pdfjs.getDocument({
    range,
    // Klein: Bis zur letzten Seite liest pdf.js jeden Seiteneintrag, und die liegen in fremden PDFs weit
    // verstreut. Zusammenhängende Stücke, etwa ein Bild, holt es trotzdem in einem.
    rangeChunkSize: 128 * 1024,
    disableStream: true,
    disableAutoFetch: true,
    wasmUrl: HILFSDATEIEN,
    standardFontDataUrl: HILFSDATEIEN,
  });
}

/**
 * Zeigt ein PDF seitenweise zum Blättern und lädt dabei nur die Seiten, die in
 * Sicht kommen.
 *
 * @param seite Hier beginnt die Anzeige, gezählt ab 1.
 */
export default function PdfAnzeige({ datei, titel, seite = 1 }: { datei: PdfDatei; titel: string; seite?: number }) {
  const [dokument, setDokument] = useState<PDFDocumentProxy | null>(null);
  const [verhaeltnis, setVerhaeltnis] = useState(1.414);
  const [fehler, setFehler] = useState(false);
  const [stufe, setStufe] = useState(0);
  const [breite, setBreite] = useState(0);
  const [aktuell, setAktuell] = useState(seite);
  const rahmen = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let vorbei = false;
    let aufgabe: Awaited<ReturnType<typeof oeffnen>> | null = null;
    setDokument(null);
    setFehler(false);
    (async () => {
      aufgabe = await oeffnen(datei, () => { if (!vorbei) setFehler(true); });
      if (vorbei) return void aufgabe.destroy();
      const doc = await aufgabe.promise;
      const { width, height } = (await doc.getPage(1)).getViewport({ scale: 1 });
      if (vorbei) return;
      setVerhaeltnis(height / width);
      setDokument(doc);
    })().catch(() => { if (!vorbei) setFehler(true); });
    return () => {
      vorbei = true;
      void aufgabe?.destroy();
    };
  }, [datei]);

  useEffect(() => {
    const kasten = rahmen.current;
    if (!kasten) return;
    const waechter = new ResizeObserver(() => setBreite(kasten.clientWidth));
    waechter.observe(kasten);
    return () => waechter.disconnect();
  }, []);

  const zuSeite = (nummer: number) => {
    const kasten = rahmen.current;
    const ziel = kasten?.querySelector(`[data-seite="${nummer}"]`);
    if (!kasten || !ziel) return;
    kasten.scrollTo({
      top: kasten.scrollTop + ziel.getBoundingClientRect().top - kasten.getBoundingClientRect().top,
      left: (kasten.scrollWidth - kasten.clientWidth) / 2,
    });
  };

  const bereit = !!dokument && breite > 0;
  useEffect(() => {
    if (bereit && seite > 1) zuSeite(seite);
  }, [bereit, seite]);

  // Beim Vergrößern ändern sich alle Höhen; ohne Sprung stünde man auf einer anderen Seite.
  const vergroessern = (neu: number) => {
    const hier = aktuell;
    setStufe(neu);
    requestAnimationFrame(() => zuSeite(hier));
  };

  const beimBlaettern = () => {
    const kasten = rahmen.current;
    if (!kasten) return;
    const mitte = kasten.getBoundingClientRect().top + kasten.clientHeight / 2;
    const treffer = [...kasten.querySelectorAll<HTMLElement>("[data-seite]")]
      .find((s) => s.getBoundingClientRect().bottom >= mitte);
    if (treffer) setAktuell(Number(treffer.dataset.seite));
  };

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div
        ref={rahmen}
        onScroll={beimBlaettern}
        tabIndex={0}
        role="region"
        aria-label={titel}
        className="h-[56dvh] overflow-auto sm:h-[66dvh] rounded border bg-muted/40"
      >
        {fehler && (
          <p className="p-6 text-center text-sm text-muted-foreground">
            Das Dokument lässt sich hier nicht anzeigen. Herunterladen geht trotzdem.
          </p>
        )}
        {!fehler && !bereit && (
          <p className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 size={16} className="animate-spin" /> Lade …
          </p>
        )}
        {bereit && Array.from({ length: dokument.numPages }, (_, i) => (
          <Seite key={i} dokument={dokument} nummer={i + 1} breite={breite * STUFEN[stufe]} verhaeltnis={verhaeltnis} />
        ))}
      </div>
      {bereit && (
        <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
          <label className="flex items-center gap-2">
            Seite
            <input
              aria-label="Seite"
              key={aktuell}
              defaultValue={aktuell}
              inputMode="numeric"
              className="h-9 w-16 rounded-md border border-input bg-background px-2 text-center"
              onKeyDown={(e) => { if (e.key === "Enter") zuSeite(Number(e.currentTarget.value)); }}
              onBlur={(e) => { if (Number(e.currentTarget.value) !== aktuell) zuSeite(Number(e.currentTarget.value)); }}
            />
            von {dokument.numPages}
          </label>
          <div className="flex gap-1">
            <Button variant="outline" size="icon" aria-label="Kleiner" disabled={stufe === 0} onClick={() => vergroessern(stufe - 1)}>
              <ZoomOut size={16} />
            </Button>
            <Button variant="outline" size="icon" aria-label="Größer" disabled={stufe === STUFEN.length - 1} onClick={() => vergroessern(stufe + 1)}>
              <ZoomIn size={16} />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function Seite({ dokument, nummer, breite, verhaeltnis }: { dokument: PDFDocumentProxy; nummer: number; breite: number; verhaeltnis: number }) {
  const platz = useRef<HTMLDivElement>(null);
  const [inSicht, setInSicht] = useState(false);
  const [eigenes, setEigenes] = useState<number | null>(null);

  useEffect(() => {
    const element = platz.current;
    if (!element) return;
    const waechter = new IntersectionObserver(([e]) => setInSicht(e.isIntersecting), { rootMargin: "50% 0px" });
    waechter.observe(element);
    return () => waechter.disconnect();
  }, []);

  useEffect(() => {
    const element = platz.current;
    if (!inSicht || !element) return;
    let vorbei = false;
    let zeichnet: RenderTask | null = null;
    const leinwand = document.createElement("canvas");
    // Beim schnellen Blättern erst laden, wo jemand anhält.
    const start = setTimeout(async () => {
      try {
        const seite = await dokument.getPage(nummer);
        if (vorbei) return;
        const roh = seite.getViewport({ scale: 1 });
        setEigenes(roh.height / roh.width);
        const wunsch = (breite / roh.width) * Math.min(window.devicePixelRatio || 1, 2);
        const grenze = Math.sqrt(MAX_BILDPUNKTE / (roh.width * roh.height));
        const viewport = seite.getViewport({ scale: Math.min(wunsch, grenze) });
        leinwand.width = viewport.width;
        leinwand.height = viewport.height;
        leinwand.className = "block h-full w-full";
        zeichnet = seite.render({ canvas: leinwand, viewport });
        await zeichnet.promise;
        if (!vorbei) element.replaceChildren(leinwand);
      } catch {
        // Abgebrochen, weil die Seite aus der Sicht ist; sonst bleibt sie leer.
      }
    }, 120);
    return () => {
      vorbei = true;
      clearTimeout(start);
      zeichnet?.cancel();
      // Safari gibt den Speicher einer Leinwand erst frei, wenn sie keine Fläche mehr hat.
      leinwand.width = leinwand.height = 0;
      element.replaceChildren();
    };
  }, [inSicht, dokument, nummer, breite]);

  return (
    <div
      ref={platz}
      data-seite={nummer}
      className="mx-auto mb-2 bg-white shadow-sm"
      style={{ width: breite, height: breite * (eigenes ?? verhaeltnis) }}
    />
  );
}
