import { useEffect, useRef, useState } from "react";
import { buchNachIsbn } from "@/daten/buchangaben";
import { seitenInReihenfolge } from "@/lib/scan/abschluss";
import { textLaden, type Sitzung } from "@/lib/scan/speicher";
import { angabenVereinen, isbnFinden, MASS_SEITEN, titelseiteLesen, type Buchangaben } from "@/lib/scan/titelei";
import type { OcrZustand } from "./useTexterkennung";

/** Hinten am Buch steht die ISBN manchmal auf der letzten Seite oder dem Rückendeckel. */
const HINTEN_SEITEN = 3;

/** Ein Vorschlag für die Angaben zum Buch, mit Herkunft. */
export type TitelVorschlag = Buchangaben & {
  /** Der Katalog, aus dem die Angaben stammen; fehlt bei eigener Lesung der Titelseite. */
  quelle?: string;
  isbn?: string;
};

/**
 * Liest Titel, Autor und Jahr aus dem Buch, sobald die Texterkennung die
 * vorderen Seiten gelesen hat: über die ISBN aus dem Katalog, sonst von der
 * Titelseite. Neu gerechnet wird nur, wenn sich unter diesen Seiten etwas
 * geändert hat.
 */
export function useTitelVorschlag(sitzung: Sitzung | null, stand: Record<string, OcrZustand>): TitelVorschlag | null {
  const [vorschlag, setVorschlag] = useState<TitelVorschlag | null>(null);
  const katalog = useRef(new Map<string, Awaited<ReturnType<typeof buchNachIsbn>>>());

  const seiten = sitzung ? seitenInReihenfolge(sitzung) : [];
  const vorne = seiten.slice(0, MASS_SEITEN);
  const hinten = seiten.length > MASS_SEITEN ? seiten.slice(-HINTEN_SEITEN) : [];
  const gelesen = [...vorne, ...hinten].filter((s) => stand[s.id]?.zustand === "fertig").map((s) => s.id);
  const schluessel = gelesen.join(",");

  useEffect(() => {
    if (!schluessel) { setVorschlag(null); return; }
    let aus = false;
    const t = setTimeout(async () => {
      const ids = schluessel.split(",");
      const texte = new Map(await Promise.all(ids.map(async (id) => [id, await textLaden(id).catch(() => undefined)] as const)));
      const vorneGelesen = vorne.map((s) => ({ text: texte.get(s.id)?.text ?? "", woerter: texte.get(s.id)?.woerter }));
      const titelseite = titelseiteLesen(vorneGelesen);
      const isbn = isbnFinden([...texte.values()].map((x) => x?.text ?? "").join("\n"));
      let gefunden = isbn ? katalog.current.get(isbn) : null;
      if (isbn && gefunden === undefined) {
        gefunden = await buchNachIsbn(isbn).catch(() => null);
        katalog.current.set(isbn, gefunden);
      }
      if (aus) return;
      const vereint = angabenVereinen(gefunden ?? null, titelseite);
      const leer = !vereint.titel && !vereint.autor && !vereint.jahr;
      setVorschlag(leer ? null : { ...vereint, ...(gefunden ? { quelle: gefunden.quelle } : {}), ...(isbn ? { isbn } : {}) });
    }, 1500);
    return () => { aus = true; clearTimeout(t); };
  }, [schluessel]); // eslint-disable-line react-hooks/exhaustive-deps

  return vorschlag;
}
