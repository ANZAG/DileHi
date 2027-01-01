import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowLeftRight, ArrowRight, Camera, ChevronUp, Crop, Loader2, RotateCcw, RotateCw, Trash2 } from "lucide-react";
import type { Aufnahme } from "@/lib/scan/speicher";
import { SCHRIFT_NAME } from "@/lib/scan/ocr";
import { pruefungFuer, type Pruefung } from "@/lib/scan/pruefung";
import { aufsFormat, buchVerhaeltnis } from "@/lib/scan/buchformat";
import { NEUE_ANSICHT, kleid } from "@/lib/neueAnsicht";
import SeitenMenue, { type SeitenTat } from "@/neu/components/scan/SeitenMenue";
import type { OcrZustand } from "./useTexterkennung";

/**
 * Die gescannten Seiten in ihrer Reihenfolge. Eine Aufnahme kann zwei Seiten
 * haben (Doppelseite); verschoben, neu zugeschnitten und gelöscht wird je
 * Aufnahme, eine einzelne Seite lässt sich aber auch allein entfernen
 * (etwa eine leere Rückseite).
 *
 * Bei einem dicken Buch zeigt sie nur die letzten Aufnahmen: Hunderte
 * Vorschaubilder machen das Handy träge. Ältere kommen auf Wunsch dazu, in
 * Schritten; eine Seite mit Warnung bleibt immer sichtbar.
 *
 * Die Vorschaubilder stehen im Format des Buches, wie im PDF: Seiten, die
 * nur seitlich gestaucht oder gestreckt sind, füllen es ganz.
 */

/** So viele Aufnahmen zeigt die Liste am Ende, so viele kommen je Tipp dazu. */
const ZULETZT = 12;
const SCHRITT = 40;

interface Props {
  aufnahmen: Aufnahme[];
  bilder: Map<string, string>;
  ocr: Record<string, OcrZustand>;
  onVerschieben: (aufnahmeId: string, richtung: -1 | 1) => void;
  onAufnahmeLoeschen: (aufnahmeId: string) => void;
  onSeiteLoeschen: (aufnahmeId: string, seiteId: string) => void;
  onZuschneiden: (aufnahmeId: string) => void;
  onSeiteDrehen: (aufnahmeId: string, seiteId: string) => void;
  /** Die ganze Aufnahme um 180° drehen und neu verarbeiten. */
  onUmdrehen?: (aufnahmeId: string) => void;
  /** Die beiden Seiten einer Doppelseite tauschen. */
  onTauschen?: (aufnahmeId: string) => void;
  onNeuLesen: (seiteId: string) => void;
  /** Die unsicher gelesenen Wörter einer Seite durchsehen. */
  onGegenlesen?: (seite: { id: string; bildId: string; nummer: number }) => void;
  /** Neu aufnehmen: eine Seite (seiteId) oder die ganze Aufnahme. */
  onErsetzen: (aufnahmeId: string, seiteId?: string) => void;
  /** Wartet gerade auf Ersatz (Aufnahme, ggf. nur diese Seite). */
  ersetztWird?: string;
  ersetztSeite?: string;
  /** Eben ersetzt: kurz hervorheben. */
  markiert?: string | null;
  /** Für diese Seiten fehlt noch das Vorschaubild (sie sind eben sichtbar geworden). */
  onBilderNoetig?: (bildIds: string[]) => void;
}

function Lesestand({ z, pruefung, onNeu }: { z: OcrZustand | undefined; pruefung: Pruefung | null; onNeu: () => void }) {
  if (!z || z.zustand === "wartet") return <span className="text-muted-foreground">Text: wartet</span>;
  if (z.zustand === "nachts") return <span className="text-muted-foreground" title="Den Text dieser Seite liest nach dem Hochladen der Server.">{kleid("Text: Server", "Text folgt")}</span>;
  if (z.zustand === "liest") return <span className="inline-flex items-center gap-1 text-muted-foreground"><Loader2 size={10} className="animate-spin" /> liest</span>;
  if (z.zustand === "fehler") {
    return (
      <button type="button" onClick={onNeu} title={z.fehler} className="inline-flex items-center gap-1 text-destructive hover:underline">
        <RotateCcw size={10} /> {kleid("Fehler – neu lesen", "Neu lesen")}
      </button>
    );
  }
  if (pruefung?.art === "leer") return <span className="text-muted-foreground" title="Kaum Tinte – eine leere Seite. Sie bleibt, damit die Zählung zum Buch stimmt.">leer</span>;
  const farbe = pruefung?.art === "pruefen"
    ? "text-amber-700 dark:text-amber-400"
    : pruefung && !pruefung.textseite ? "text-muted-foreground"
    : z.sicherheit >= 75 ? "text-green-700 dark:text-green-400" : z.sicherheit >= 55 ? "text-amber-700 dark:text-amber-400" : "text-destructive";
  return (
    <span className={farbe} title={`${SCHRIFT_NAME[z.schrift]}, Sicherheit der Erkennung`}>
      Text {Math.round(z.sicherheit)} %
    </span>
  );
}

export function Seitenliste({ aufnahmen, bilder, ocr, onVerschieben, onAufnahmeLoeschen, onSeiteLoeschen, onZuschneiden, onSeiteDrehen, onUmdrehen, onTauschen, onNeuLesen, onGegenlesen, onErsetzen, ersetztWird, ersetztSeite, markiert, onBilderNoetig }: Props) {
  const [mehr, setMehr] = useState(0);
  const verhaeltnis = useMemo(() => buchVerhaeltnis(aufnahmen.flatMap((a) => a.seiten)), [aufnahmen]);
  const ab = Math.max(0, aufnahmen.length - ZULETZT - mehr);
  const ersteNummer: number[] = [];
  let zaehler = 0;
  for (const a of aufnahmen) { ersteNummer.push(zaehler + 1); zaehler += a.seiten.length; }
  const sichtbar = aufnahmen
    .map((a, ai) => ({ a, ai }))
    .filter(({ a, ai }) => ai >= ab || a.id === markiert || a.id === ersetztWird || a.seiten.some((s) => pruefungFuer(s.befund)?.art === "pruefen"));
  const verborgen = aufnahmen.length - sichtbar.length;
  const verborgeneSeiten = ab > 0 ? ersteNummer[ab] - 1 : 0;

  const fehlend = sichtbar.flatMap(({ a }) => a.seiten).filter((s) => !bilder.has(s.bildId)).map((s) => s.bildId);
  const fehlendSchluessel = fehlend.join(",");
  useEffect(() => {
    if (fehlend.length) onBilderNoetig?.(fehlend);
  }, [fehlendSchluessel]); // eslint-disable-line react-hooks/exhaustive-deps

  const tatenFuer = (a: Aufnahme, ai: number, seiteId: string): SeitenTat[] => {
    const doppelt = a.seiten.length > 1;
    return [
      { name: "Neu aufnehmen", Zeichen: Camera, tun: () => onErsetzen(a.id, seiteId) },
      { name: "Drehen", Zeichen: RotateCw, tun: () => onSeiteDrehen(a.id, seiteId) },
      { name: "Zuschneiden", Zeichen: Crop, tun: () => onZuschneiden(a.id) },
      ...(doppelt && onTauschen ? [{ name: "Seiten tauschen", Zeichen: ArrowLeftRight, tun: () => onTauschen(a.id) }] : []),
      ...(onUmdrehen ? [{ name: doppelt ? "Beide auf den Kopf drehen" : "Auf den Kopf drehen", Zeichen: RotateCw, tun: () => onUmdrehen(a.id) }] : []),
      ...(doppelt ? [{ name: "Beide neu aufnehmen", Zeichen: Camera, tun: () => onErsetzen(a.id) }] : []),
      ...(ai > 0 ? [{ name: "Nach vorn", Zeichen: ArrowLeft, tun: () => onVerschieben(a.id, -1) }] : []),
      ...(ai < aufnahmen.length - 1 ? [{ name: "Nach hinten", Zeichen: ArrowRight, tun: () => onVerschieben(a.id, 1) }] : []),
    ];
  };

  return (
    <div className="space-y-3">
    {verborgen > 0 && (
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <span>S. 1–{verborgeneSeiten} sind ausgeblendet.</span>
        <button type="button" onClick={() => setMehr((m) => m + SCHRITT)} className="inline-flex items-center gap-1 px-2 py-1 rounded border hover:bg-muted text-foreground">
          <ChevronUp size={14} /> Weitere zeigen
        </button>
        <button type="button" onClick={() => setMehr(aufnahmen.length)} className="px-2 py-1 rounded border hover:bg-muted text-foreground">
          Alle zeigen
        </button>
      </div>
    )}
    <div className={kleid("grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4", "scanseiten")}>
      {sichtbar.map(({ a, ai }) => {
        let nummer = ersteNummer[ai] - 1;
        return (
        <div
          key={a.id}
          id={`aufnahme-${a.id}`}
          className={`${kleid("rounded-lg border bg-card p-2 space-y-2 transition-shadow", "")} ${a.seiten.length > 1 ? "col-span-2" : ""} ${markiert === a.id ? kleid("ring-2 ring-green-600", "neu") : ""}`}
        >
          <div className="flex gap-2">
            {a.seiten.map((s) => {
              nummer += 1;
              const url = bilder.get(s.bildId);
              const wartet = ersetztWird === a.id && (!ersetztSeite || ersetztSeite === s.id);
              const pruefung = pruefungFuer(s.befund);
              return (
                <div key={s.id} className="flex-1 min-w-0 space-y-1">
                  <div
                    className={`relative bg-muted rounded overflow-hidden ${verhaeltnis ? "" : "aspect-[3/4]"} ${wartet ? "ring-2 ring-primary" : pruefung?.art === "pruefen" ? "ring-2 ring-amber-500" : ""}`}
                    style={verhaeltnis ? { aspectRatio: `1 / ${verhaeltnis}` } : undefined}
                  >
                    {url && <img src={url} alt={`Seite ${nummer}`} loading="lazy" className={`absolute inset-0 w-full h-full ${aufsFormat(s, verhaeltnis) ? "object-fill" : "object-contain"}`} />}
                    {NEUE_ANSICHT ? (
                      <>
                        {wartet && <span className="wartet">Wird neu aufgenommen</span>}
                        <SeitenMenue nummer={nummer} taten={tatenFuer(a, ai, s.id)} loeschen={() => (a.seiten.length > 1 ? onSeiteLoeschen(a.id, s.id) : onAufnahmeLoeschen(a.id))} />
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => onSeiteDrehen(a.id, s.id)}
                          aria-label={`Seite ${nummer} um 90° drehen`}
                          title="Diese Seite um 90° drehen"
                          className="absolute top-1 left-1 h-6 w-6 inline-flex items-center justify-center rounded bg-background/80 hover:bg-background"
                        >
                          <RotateCw size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => onErsetzen(a.id, s.id)}
                          aria-label={`Seite ${nummer} neu aufnehmen`}
                          title="Diese Seite neu aufnehmen – die nächste Aufnahme kommt an ihre Stelle"
                          className={`absolute bottom-1 right-1 h-7 px-2 inline-flex items-center gap-1 rounded text-[11px] ${wartet ? "bg-primary text-primary-foreground" : "bg-background/85 hover:bg-background"}`}
                        >
                          <Camera size={12} /> {wartet ? "wartet" : "Neu"}
                        </button>
                        {a.seiten.length > 1 && (
                          <button
                            type="button"
                            onClick={() => onSeiteLoeschen(a.id, s.id)}
                            aria-label={`Seite ${nummer} entfernen`}
                            className="absolute top-1 right-1 h-6 w-6 inline-flex items-center justify-center rounded bg-background/80 hover:bg-background"
                          >
                            <Trash2 size={12} />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                  <div className={kleid("flex justify-between gap-1 text-[11px]", "unterschrift")}>
                    <span className="font-medium">{kleid("S.", "Seite")} {nummer}</span>
                    <Lesestand z={ocr[s.id]} pruefung={pruefung} onNeu={() => onNeuLesen(s.id)} />
                  </div>
                  {(() => {
                    const z = ocr[s.id];
                    if (!onGegenlesen || z?.zustand !== "fertig" || !z.zweifelhaft || pruefung?.art === "leer") return null;
                    const seite = { id: s.id, bildId: s.bildId, nummer };
                    return (
                      <button
                        type="button"
                        onClick={() => onGegenlesen(seite)}
                        className="w-full text-left text-[11px] leading-tight text-muted-foreground hover:text-foreground hover:underline"
                        title="Die unsicher gelesenen Wörter dieser Seite durchsehen"
                      >
                        {z.zweifelhaft} {z.zweifelhaft === 1 ? "Wort" : "Wörter"} gegenlesen
                      </button>
                    );
                  })()}
                  {pruefung?.art === "pruefen" && (
                    <button
                      type="button"
                      onClick={() => onErsetzen(a.id, s.id)}
                      className="w-full text-left text-[11px] leading-tight text-amber-800 dark:text-amber-300 hover:underline"
                      title="Diese Seite neu aufnehmen"
                    >
                      ⚠ {pruefung.gruende.join(" · ")} – neu aufnehmen?
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          {!NEUE_ANSICHT && (
            <div className="flex justify-between">
              <div className="flex gap-1">
                <button type="button" disabled={ai === 0} onClick={() => onVerschieben(a.id, -1)} aria-label="nach vorn" className="h-7 w-7 inline-flex items-center justify-center rounded border hover:bg-muted disabled:opacity-30">
                  <ArrowLeft size={14} />
                </button>
                <button type="button" disabled={ai === aufnahmen.length - 1} onClick={() => onVerschieben(a.id, 1)} aria-label="nach hinten" className="h-7 w-7 inline-flex items-center justify-center rounded border hover:bg-muted disabled:opacity-30">
                  <ArrowRight size={14} />
                </button>
              </div>
              <div className="flex gap-1">
                {onTauschen && a.seiten.length === 2 && (
                  <button type="button" onClick={() => onTauschen(a.id)} aria-label="Seiten tauschen" title="Linke und rechte Seite tauschen" className="h-7 w-7 inline-flex items-center justify-center rounded border hover:bg-muted">
                    <ArrowLeftRight size={14} />
                  </button>
                )}
                {onUmdrehen && (
                  <button type="button" onClick={() => onUmdrehen(a.id)} aria-label="Aufnahme umdrehen" title="Auf dem Kopf? Um 180° drehen – bei einer Doppelseite tauschen die Seiten dabei die Plätze" className="h-7 px-1.5 inline-flex items-center gap-0.5 rounded border hover:bg-muted text-[11px]">
                    <RotateCw size={12} />180°
                  </button>
                )}
                {a.seiten.length > 1 && (
                  <button type="button" onClick={() => onErsetzen(a.id)} aria-label="Doppelseite neu aufnehmen" title="Beide Seiten neu aufnehmen" className="h-7 w-7 inline-flex items-center justify-center rounded border hover:bg-muted">
                    <Camera size={14} />
                  </button>
                )}
                <button type="button" onClick={() => onZuschneiden(a.id)} aria-label="neu zuschneiden" title="Neu zuschneiden" className="h-7 w-7 inline-flex items-center justify-center rounded border hover:bg-muted">
                  <Crop size={14} />
                </button>
                <button type="button" onClick={() => onAufnahmeLoeschen(a.id)} aria-label="Aufnahme löschen" title="Aufnahme löschen" className="h-7 w-7 inline-flex items-center justify-center rounded border hover:bg-muted text-destructive">
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          )}
        </div>
        );
      })}
    </div>
    </div>
  );
}
