import { verarbeiten, type JpegMacher, type LeinwandMacher, type Verarbeitet, type Zuschnitt } from "./verarbeitungKern";

export type { FertigeSeite, Verarbeitet, Zuschnitt } from "./verarbeitungKern";

/**
 * Aufruf der Bildverarbeitung von der Seite aus: im Web Worker, wenn der
 * Browser dort eine Leinwand hat, sonst auf der Seite selbst.
 */

let worker: Worker | null | undefined;
let naechste = 0;
/** Was der Worker gerade rechnet; `abgestuerzt` heisst, dass er nicht mehr antworten wird. */
const offen = new Map<number, { ok: (s: Verarbeitet) => void; fehler: (e: Error) => void; abgestuerzt: () => void }>();
let hatGeantwortet = false;
let abstuerze = 0;
/** So oft wird eine Aufnahme gerechnet, wenn der Worker dabei abstürzt. */
const VERSUCHE = 2;

/**
 * Der Worker ist abgestürzt (Speicher voll) oder liess sich nicht laden. Er
 * antwortet dann nie mehr; ohne neuen wartete der Scanner für immer. Kam nie
 * eine Antwort, geht es in diesem Browser nicht: dann auf der Seite selbst.
 */
function neuBeginnen() {
  worker?.terminate();
  worker = ++abstuerze >= VERSUCHE && !hatGeantwortet ? null : undefined;
  const auftraege = [...offen.values()];
  offen.clear();
  for (const a of auftraege) a.abgestuerzt();
}

function holeWorker(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    if (typeof OffscreenCanvas === "undefined") throw new Error("keine Leinwand im Worker");
    worker = new Worker(new URL("./verarbeitung.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (e: MessageEvent<{ id: number; ergebnis?: Verarbeitet; fehler?: string }>) => {
      const auftrag = offen.get(e.data.id);
      if (!auftrag) return;
      offen.delete(e.data.id);
      hatGeantwortet = true;
      if (e.data.ergebnis) auftrag.ok(e.data.ergebnis);
      else auftrag.fehler(new Error(e.data.fehler ?? "Das Bild liess sich nicht verarbeiten."));
    };
    worker.onerror = neuBeginnen;
    worker.onmessageerror = neuBeginnen;
  } catch {
    worker = null;
  }
  return worker;
}

const aufDerSeite: LeinwandMacher = (b, h) => {
  const c = document.createElement("canvas");
  c.width = b;
  c.height = h;
  return c;
};

const jpegAufDerSeite: JpegMacher = (l, q) =>
  new Promise((ok, fehler) =>
    (l as HTMLCanvasElement).toBlob((b) => (b ? ok(b) : fehler(new Error("JPEG fehlgeschlagen."))), "image/jpeg", q)
  );

/** Ein Kamerabild zu fertigen Seiten – im Hintergrund, wenn der Browser es kann. */
export function seitenAusAufnahme(roh: Blob, z: Zuschnitt): Promise<Verarbeitet> {
  return new Promise((ok, fehler) => {
    const rechnen = (versuch: number) => {
      const w = holeWorker();
      if (!w) return void verarbeiten(roh, z, aufDerSeite, jpegAufDerSeite).then(ok, fehler);
      if (versuch > VERSUCHE) return fehler(new Error("Die Bildverarbeitung ist abgestürzt. Nimm die Seite bitte noch einmal auf."));
      const id = ++naechste;
      offen.set(id, { ok, fehler, abgestuerzt: () => rechnen(versuch + 1) });
      w.postMessage({ id, roh, zuschnitt: z });
    };
    rechnen(1);
  });
}
