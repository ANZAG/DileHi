import { useCallback, useMemo } from "react";
import { useQuellen, useTafeln, useVerweise } from "@/hooks/useBibliothek";
import type { Quelle } from "@/lib/bibliothek";
import type { Kapitelblock, Kapiteltext } from "@/lib/bibliothekKapitel";

const BELEG = /\b[A-Z][A-Z0-9]{1,9}-(?:\d{4}|T\d+)\b/g;
const KURZ = 46;

/** Die Karten und Tafeln, auf die sich ein Text stützt, in der Reihenfolge, in der sie vorkommen. */
export const belegeIn = (text: string): string[] => [...new Set(text.match(BELEG) ?? [])];

/** Jeder Text eines Blocks, der Belege tragen kann. */
function blocktext(block: Kapitelblock, data: Kapiteltext["data"]): string {
  switch (block.art) {
    case "text":
    case "hinweis":
    case "ueberschrift":
      return block.text;
    case "bilder":
      return block.bilder.map((b) => b.text).join("\n");
    case "vergleich":
      return block.seiten.map((s) => s.text).join("\n");
    case "zeitleiste":
    case "meldungen":
      return block.zeilen.map((z) => z.text).join("\n");
    case "stellen":
      return [block.bild.text, ...block.stellen.map((s) => s.text)].join("\n");
    case "stufen":
      return block.stufen.flat().map((s) => s.text).join("\n");
    case "anzahl":
      return block.zeilen.map((z) => z.name).join("\n");
    case "spalten":
      return block.spalten.join("\n");
    case "kette":
      return block.glieder.map((g) => g.text).join("\n");
    case "spiel":
      return JSON.stringify((data.spiele ?? []).filter((s) => block.spiele.includes(s.id)));
    default:
      return JSON.stringify(data[block.art] ?? "");
  }
}

/** Zählt die Belege eines Kapitels durch; derselbe Beleg behält seine Zahl. */
export function belegnummern(bloecke: Kapitelblock[], data: Kapiteltext["data"]): Map<string, number> {
  const ids = belegeIn(bloecke.map((b) => blocktext(b, data)).join("\n"));
  return new Map(ids.map((id, i) => [id, i + 1]));
}

/** Eine Quelle in Kurzform: bei Büchern Name und Jahr, sonst der Anfang des Titels. */
export function kurztitel({ title, year }: Pick<Quelle, "title" | "year">): string {
  const verfasser = title.match(/^([A-ZÄÖÜ][\p{L}-]+), [^:/]+(\/)?[^:]*:/u);
  const jahr = year?.match(/\b1\d{3}\b|\b20\d{2}\b/)?.[0];
  let name = verfasser ? `${verfasser[1]}${verfasser[2] ? " u. a." : ""}` : title.split(/ \(|: | – |, (?=Ausgabe|Entwurf|konsolidiert|zusammengestellt|Teil )/)[0];
  if (name.length > KURZ) name = `${name.slice(0, name.lastIndexOf(" ", KURZ))} …`;
  return jahr && !name.includes(jahr) ? `${name} ${jahr}` : name;
}

/** Nennt zu einer Karte oder Tafel kurz, worauf sie sich stützt, z. B. „Kraus 2004, S. 230“. */
export function useKurzbeleg(): (id: string) => string | null {
  const { data: verweise = [] } = useVerweise();
  const { data: quellen = [] } = useQuellen();
  const { data: tafeln = [] } = useTafeln();
  const belege = useMemo(() => {
    const titel = new Map(quellen.map((q) => [q.id, kurztitel(q)]));
    const tafeltitel = new Map(tafeln.map((t) => [t.id, t.title]));
    const liste = new Map<string, string>(tafeltitel);
    for (const v of verweise) {
      // Die erste Fundstelle ist die wichtigste; die übrigen stehen auf der Karte.
      if (liste.has(v.card_id)) continue;
      const name = v.source_id ? titel.get(v.source_id) : v.plate_id ? tafeltitel.get(v.plate_id) : undefined;
      if (name) liste.set(v.card_id, v.page ? `${name}, ${/^\d/.test(v.page) ? "S. " : ""}${v.page}` : name);
    }
    return liste;
  }, [verweise, quellen, tafeln]);
  return useCallback((id: string) => belege.get(id) ?? null, [belege]);
}
