import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, Eraser } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { wortKorrigieren, zweifelhafteWoerter } from "@/lib/scan/korrektur";
import { dateiLaden, textLaden, textSpeichern, type GespeicherterText } from "@/lib/scan/speicher";
import type { Wort } from "@/lib/scan/pdf";

/**
 * Gegenlesen einer Seite: Die Wörter, bei denen die Erkennung unsicher war,
 * eines nach dem anderen – oben der Ausschnitt aus dem Bild, darunter das
 * Gelesene zum Berichtigen. Mit der Eingabetaste geht es weiter. Jede
 * Berichtigung wird sofort gespeichert und gilt für Text und PDF.
 */

interface Props {
  /** Die Seite zum Gegenlesen, oder null (geschlossen). */
  seite: { id: string; bildId: string; nummer: number } | null;
  onSchliessen: () => void;
  /** Nach jeder Änderung: wie viele zweifelhafte Wörter noch übrig sind. */
  onGeaendert: (seiteId: string, zweifelhaft: number) => void;
}

/** Breite des Ausschnitts im Dialog (Punkte). */
const AUSSCHNITT_BREITE = 640;

function ausschnittZeichnen(c: HTMLCanvasElement, bild: ImageBitmap, w: Wort) {
  // Etwas Zeile links und rechts: Ein Wort liest sich im Zusammenhang besser.
  const h = Math.max(8, w.y1 - w.y0);
  const x0 = Math.max(0, w.x0 - h * 4), x1 = Math.min(bild.width, w.x1 + h * 4);
  const y0 = Math.max(0, w.y0 - h * 0.7), y1 = Math.min(bild.height, w.y1 + h * 0.7);
  const m = Math.min(4, AUSSCHNITT_BREITE / Math.max(1, x1 - x0));
  c.width = Math.round((x1 - x0) * m);
  c.height = Math.round((y1 - y0) * m);
  const ctx = c.getContext("2d")!;
  ctx.drawImage(bild, x0, y0, x1 - x0, y1 - y0, 0, 0, c.width, c.height);
  ctx.strokeStyle = "rgba(217, 119, 6, 0.9)";
  ctx.lineWidth = 2;
  ctx.strokeRect((w.x0 - x0) * m - 3, (w.y0 - y0) * m - 3, (w.x1 - w.x0) * m + 6, (w.y1 - w.y0) * m + 6);
}

export function WoerterPruefen({ seite, onSchliessen, onGeaendert }: Props) {
  const [text, setText] = useState<GespeicherterText | null>(null);
  const [bild, setBild] = useState<ImageBitmap | null>(null);
  /** Stellen der Wörter, die bei Öffnen zweifelhaft waren – die Liste bleibt, auch wenn eines berichtigt ist. */
  const [liste, setListe] = useState<Wort[]>([]);
  const [pos, setPos] = useState(0);
  const [eingabe, setEingabe] = useState("");
  const leinwand = useRef<HTMLCanvasElement>(null);
  const feld = useRef<HTMLInputElement>(null);
  const textRef = useRef(text);
  textRef.current = text;

  useEffect(() => {
    if (!seite) return;
    let aktiv = true;
    let geladen: ImageBitmap | null = null;
    (async () => {
      const [t, b] = await Promise.all([textLaden(seite.id), dateiLaden(seite.bildId)]);
      if (!aktiv || !t || !b) return;
      geladen = await createImageBitmap(b);
      if (!aktiv) { geladen.close(); return; }
      setText(t);
      setBild(geladen);
      setListe(zweifelhafteWoerter(t.woerter).map((i) => t.woerter[i]));
      setPos(0);
    })();
    return () => {
      aktiv = false;
      geladen?.close();
      setText(null);
      setBild(null);
      setListe([]);
    };
  }, [seite]);

  const aktuell = liste[pos];
  // Das Wort-Objekt bleibt beim Berichtigen ein anderes; gesucht wird es an seinem Rahmen.
  const stelle = (t: GespeicherterText, w: Wort) => t.woerter.findIndex((x) => x.x0 === w.x0 && x.y0 === w.y0 && x.x1 === w.x1 && x.y1 === w.y1);
  useEffect(() => {
    if (!aktuell || !bild || !leinwand.current) return;
    ausschnittZeichnen(leinwand.current, bild, aktuell);
    // Beim Zurückgehen das schon Berichtigte zeigen, nicht das ursprünglich Gelesene.
    const t = textRef.current;
    const i = t ? stelle(t, aktuell) : -1;
    setEingabe(i >= 0 && t ? t.woerter[i].text : aktuell.text);
    feld.current?.focus();
    feld.current?.select();
  }, [aktuell, bild]);

  const uebernehmen = async (neu: string) => {
    if (!seite || !text || !aktuell) return;
    const i = stelle(text, aktuell);
    const geaendert = i >= 0 ? wortKorrigieren(text, i, neu) : text;
    setText(geaendert);
    await textSpeichern(seite.id, geaendert);
    onGeaendert(seite.id, zweifelhafteWoerter(geaendert.woerter).length);
    if (pos + 1 < liste.length) setPos(pos + 1);
    else onSchliessen();
  };

  return (
    <Dialog open={!!seite} onOpenChange={(offen) => !offen && onSchliessen()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>S. {seite?.nummer}: Text gegenlesen</DialogTitle>
          <DialogDescription>
            {liste.length
              ? `Wort ${pos + 1} von ${liste.length}, bei denen die Erkennung unsicher war. Eingabetaste übernimmt und geht weiter.`
              : text ? "Auf dieser Seite gibt es keine unsicheren Wörter." : "Lädt …"}
          </DialogDescription>
        </DialogHeader>
        {aktuell && (
          <form
            className="space-y-3"
            onSubmit={(e) => { e.preventDefault(); void uebernehmen(eingabe); }}
          >
            <canvas ref={leinwand} className="block max-w-full h-auto rounded border bg-white" />
            <input
              ref={feld}
              value={eingabe}
              onChange={(e) => setEingabe(e.target.value)}
              lang="de"
              spellCheck
              autoCapitalize="off"
              className="w-full h-11 rounded-md border border-input bg-background px-3 text-lg font-serif"
              aria-label="Gelesenes Wort"
            />
            <div className="flex flex-wrap gap-2 text-sm">
              <button type="button" disabled={pos === 0} onClick={() => setPos(pos - 1)} className="inline-flex items-center gap-1 px-3 py-2 rounded-md border hover:bg-muted disabled:opacity-40">
                <ArrowLeft size={14} /> Zurück
              </button>
              <button
                type="button"
                onClick={() => void uebernehmen("")}
                title="Kein Wort (Fleck, Zierrat) – fällt aus dem Text"
                className="inline-flex items-center gap-1 px-3 py-2 rounded-md border hover:bg-muted"
              >
                <Eraser size={14} /> Kein Wort
              </button>
              <button type="submit" className="ml-auto inline-flex items-center gap-1 px-4 py-2 rounded-md bg-primary text-primary-foreground hover:bg-primary/90">
                <Check size={14} /> {eingabe === aktuell.text ? "Stimmt so" : "Übernehmen"}
              </button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
