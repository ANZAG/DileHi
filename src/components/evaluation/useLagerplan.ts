import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  findeEngstellen, standflaeche, stehenDrueber, stelleAuf, umrissDesLagers,
  type GespeicherterPlatz, type Wiese, type Zeltplatz,
} from "./lagerflaeche";
import type { TentItem } from "./lagerzelte";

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
function usePlatzbild(pfad?: string | null, massstab?: number | null): Platzbild | undefined {
  const [bild, setBild] = useState<{ url: string; breite: number; hoehe: number } | undefined>();
  useEffect(() => {
    setBild(undefined);
    if (!pfad) return;
    let abgebrochen = false;
    (async () => {
      const { data, error } = await supabase.storage.from("internal-files").createSignedUrl(pfad, 600);
      if (error || !data?.signedUrl || abgebrochen) return;
      const img = new Image();
      img.onload = () => {
        if (!abgebrochen) setBild({ url: data.signedUrl, breite: img.naturalWidth, hoehe: img.naturalHeight });
      };
      img.src = data.signedUrl;
    })();
    return () => { abgebrochen = true; };
  }, [pfad]);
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
  zelte, gespeichert, weg, wiese, bildPfad, massstab, speichere,
}: {
  zelte: TentItem[];
  gespeichert?: Standorte | null;
  /** Gewünschter Weg zwischen zwei Zelten in Metern. */
  weg: number;
  wiese?: Wiese | null;
  bildPfad?: string | null;
  massstab?: number | null;
  speichere: (standorte: Standorte | null) => void;
}) {
  // Eigene Änderungen gelten sofort. Bis der Server sie zurückmeldet, spränge
  // das Zelt sonst kurz an die alte Stelle.
  const [eigene, setEigene] = useState<Standorte | null | undefined>(undefined);
  const standorte = eigene === undefined ? gespeichert : eigene;
  const bild = usePlatzbild(bildPfad, massstab);
  const platz = bild ?? wiese ?? undefined;

  const plaetze = useMemo(() => stelleAuf(zelte, standorte, weg, platz), [zelte, standorte, weg, platz]);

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
      engstellen: findeEngstellen(zelte, plaetze, weg),
      daneben: platz ? stehenDrueber(zelte, plaetze, platz) : [],
      /** Ein Zelt versetzen; die übrigen bleiben dabei dort, wo sie zu sehen sind. */
      versetze: (id: string, ziel: Zeltplatz) => uebernimm(alsStandorte({ ...plaetze, [id]: ziel })),
      /** Alles von Hand Verschobene verwerfen und neu aufstellen. */
      ordneNeu: () => uebernimm(null),
      /** Ob jemand Zelte von Hand gestellt hat. */
      vonHand: !!standorte && Object.keys(standorte).length > 0,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zelte, plaetze, weg, platz, bild, standorte]);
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
