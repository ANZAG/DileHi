import { useEffect, useMemo, useState } from "react";
import {
  findeEngstellen, standflaeche, stehenDrueber, stelleAuf, umrissDesLagers,
  type GespeicherterPlatz, type Standardplatz, type Wiese, type Zeltplatz,
} from "./lagerflaeche";
import type { TentItem } from "./lagerzelte";
import type { Bildadresse } from "./platzbild";

/** Bild vom Platz im echten Maßstab; Breite und Tiefe in Metern. */
export interface Platzbild extends Wiese {
  url: string;
}

type Standorte = Record<string, GespeicherterPlatz>;

const alsStandorte = (plaetze: Record<string, Zeltplatz>): Standorte =>
  Object.fromEntries(
    Object.entries(plaetze).map(([id, p]) => [id, { cx: p.cx, cy: p.cy, angle: p.winkel }])
  );

/** Das Bild vom Platz samt Größe in Metern; ohne Maßstab bleibt es weg, weil es sonst eine falsche Größe zeigte. */
function usePlatzbild(adresse?: Bildadresse, pfad?: string | null, massstab?: number | null): Platzbild | undefined {
  const [bild, setBild] = useState<{ url: string; breite: number; hoehe: number } | undefined>();
  useEffect(() => {
    setBild(undefined);
    if (!pfad || !adresse) return;
    let abgebrochen = false;
    (async () => {
      const url = await adresse(pfad).catch(() => null);
      if (!url || abgebrochen) return;
      const img = new Image();
      img.onload = () => {
        if (!abgebrochen) setBild({ url, breite: img.naturalWidth, hoehe: img.naturalHeight });
      };
      img.src = url;
    })();
    return () => { abgebrochen = true; };
  }, [adresse, pfad]);
  return useMemo(
    () => (bild && massstab ? { url: bild.url, breite: bild.breite / massstab, tiefe: bild.hoehe / massstab } : undefined),
    [bild, massstab]
  );
}

/**
 * Stand des Lagerplans: Standorte, Platzbedarf und was daran nicht passt. Alle
 * Zahlen gehören zum Plan, wie er gerade zu sehen ist – auch nach dem Verschieben.
 */
export function useLagerplan({
  zelte, standard, gespeichert, weg, wiese, bildadresse, bildPfad, massstab, speichere,
}: {
  zelte: TentItem[];
  /** Wie die Zelte des Vereins üblicherweise stehen. */
  standard: Standardplatz[];
  gespeichert?: Standorte | null;
  /** Gewünschter Weg zwischen zwei Zelten in Metern. */
  weg: number;
  wiese?: Wiese | null;
  bildadresse?: Bildadresse;
  bildPfad?: string | null;
  massstab?: number | null;
  speichere: (standorte: Standorte | null) => void;
}) {
  // Eigene Änderungen gelten sofort. Bis der Server sie zurückmeldet, spränge
  // das Zelt sonst kurz an die alte Stelle.
  const [eigene, setEigene] = useState<Standorte | null | undefined>(undefined);
  const standorte = eigene === undefined ? gespeichert : eigene;
  const bild = usePlatzbild(bildadresse, bildPfad, massstab);
  const platz = bild ?? wiese ?? undefined;

  const plaetze = useMemo(() => stelleAuf(zelte, standorte, weg, platz, standard), [zelte, standorte, weg, platz, standard]);

  return useMemo(() => {
    const uebernimm = (neu: Standorte | null) => {
      setEigene(neu);
      speichere(neu);
    };
    return {
      plaetze,
      bild,
      umriss: umrissDesLagers(zelte, plaetze),
      zeltflaeche: zelte.reduce((summe, z) => summe + standflaeche(z), 0),
      engstellen: findeEngstellen(zelte, plaetze, weg, standard),
      daneben: platz ? stehenDrueber(zelte, plaetze, platz) : [],
      /** Ein Zelt versetzen; die übrigen bleiben dabei dort, wo sie zu sehen sind. */
      versetze: (id: string, ziel: Zeltplatz) => uebernimm(alsStandorte({ ...plaetze, [id]: ziel })),
      /** Alles von Hand Verschobene verwerfen und neu aufstellen. */
      ordneNeu: () => uebernimm(null),
      /** Ob jemand Zelte von Hand gestellt hat. */
      vonHand: !!standorte && Object.keys(standorte).length > 0,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zelte, plaetze, weg, platz, bild, standorte, standard]);
}

const meter = (n: number) => `${(Math.round(n * 10) / 10).toString().replace(".", ",")} m`;

/**
 * Was am Plan nicht passt, als kurze Sätze – das Dringendste zuerst und
 * höchstens drei, damit die Liste lesbar bleibt.
 */
export function hinweiseZumPlan(
  plan: Pick<ReturnType<typeof useLagerplan>, "engstellen" | "daneben">,
  weg: number,
  ohneGroesse: string[]
): string[] {
  const saetze = [
    ...plan.engstellen.map(({ a, b, abstand }) =>
      abstand < 0.05
        ? weg > 0 ? `${a.label} und ${b.label} stehen ohne Weg aneinander.` : `${a.label} und ${b.label} stehen ineinander.`
        : `Zwischen ${a.label} und ${b.label} sind nur ${meter(abstand)}.`
    ),
    ...plan.daneben.map((z) => `${z.label} steht über den Rand.`),
  ];
  const gezeigt = saetze.length > 3 ? [...saetze.slice(0, 2), `Dazu ${saetze.length - 2} weitere Stellen.`] : saetze;
  if (ohneGroesse.length > 0) {
    gezeigt.push(`Ohne Größe und deshalb nicht im Plan: ${[...new Set(ohneGroesse)].join(", ")}.`);
  }
  return gezeigt;
}
