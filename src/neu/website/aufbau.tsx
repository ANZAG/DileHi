import { createContext, useContext } from "react";
import type { KapitelAngaben } from "./typen";

/** Ein Baustein, wie er in der Seite gespeichert ist. */
export interface Block {
  type: string;
  props?: Record<string, unknown> & { id?: string };
}

const AufbauKontext = createContext<Block[]>([]);

/**
 * Sagt den Bausteinen, in welcher Seite sie stehen: Das Kopfbild braucht die
 * Kapitel für seine Leiste, ein Kapitel seine Nummer.
 */
export const AufbauGeber = AufbauKontext.Provider;

/** Die Kapitel der Seite in ihrer Reihenfolge. */
export function useKapitel(): (KapitelAngaben & { id?: string })[] {
  return useContext(AufbauKontext)
    .filter((b) => b.type === "Kapitel")
    .map((b) => (b.props ?? {}) as unknown as KapitelAngaben & { id?: string });
}

/** Bausteine, die zu dem Kapitel über ihnen gehören. */
const IM_KAPITEL = new Set([
  "Abschnitt", "Textkarte", "Thema", "Bilderpaar", "Vorfuehrungen", "Stichworte",
  "Ausruestung", "Darstellungsliste", "MitmachWeg", "Anfrage",
]);

export const gehoertInsKapitel = (type: string) => IM_KAPITEL.has(type);

/**
 * Fasst jedes Kapitel mit seinen Abschnitten zusammen. Was danach kommt und
 * nicht zum Kapitel gehört (Galerie, Fragen), steht wieder für sich.
 */
export function gruppiere(bausteine: Block[]): Block[][] {
  const gruppen: Block[][] = [];
  for (const b of bausteine) {
    const letzte = gruppen.at(-1);
    if (letzte?.[0].type === "Kapitel" && gehoertInsKapitel(b.type)) letzte.push(b);
    else gruppen.push([b]);
  }
  return gruppen;
}
