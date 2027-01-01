/** So viele Spalten passen auf dem Handy nicht mehr lesbar nebeneinander. */
const VIELE_SPALTEN = 4;

interface Knoten {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: Knoten[];
}

const textVon = (k: Knoten): string => k.value ?? (k.children ?? []).map(textVon).join("");

function alle(knoten: Knoten, namen: string[]): Knoten[] {
  const hier = namen.includes(knoten.tagName ?? "") ? [knoten] : [];
  return [...hier, ...(knoten.children ?? []).flatMap((k) => alle(k, namen))];
}

/**
 * Rehype-Erweiterung: schreibt jeder Zelle den Namen ihrer Spalte in
 * `data-spalte` und gibt breiten Tabellen die Klasse `viele-spalten`. Damit
 * kann das Stylesheet die Zeilen auf dem Handy untereinander setzen, ohne
 * dass die Angaben ihre Überschrift verlieren.
 */
export function spaltenBenennen() {
  return (baum: Knoten) => {
    for (const tabelle of alle(baum, ["table"])) {
      const namen = alle(tabelle, ["th"]).map(textVon);
      if (namen.length >= VIELE_SPALTEN) tabelle.properties = { ...tabelle.properties, className: ["viele-spalten"] };
      for (const zeile of alle(tabelle, ["tr"])) {
        alle(zeile, ["td"]).forEach((zelle, i) => {
          zelle.properties = { ...zelle.properties, dataSpalte: namen[i] };
        });
      }
    }
  };
}
