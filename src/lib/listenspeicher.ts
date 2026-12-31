import { geraetespeicher } from "@/lib/geraetespeicher";

/**
 * Hebt ganze Listen der Wissensbibliothek auf dem Gerät auf, damit sie beim
 * nächsten Öffnen sofort da sind.
 *
 * Jede Liste trägt den Stand der Datenbank, aus dem sie stammt. Sie gilt nur,
 * solange er unverändert ist; ob das so ist, fragt der Aufrufer ab.
 */

interface Eintrag {
  stand: string;
  /** Die gelesenen Spalten: Fragt eine neue Fassung der Website andere ab, passt die alte Liste nicht mehr. */
  spalten: string;
  liste: unknown;
}

const geraet = geraetespeicher("bibliothek", 1, ["listen"], "");
const geladen = new Map<string, Eintrag>();

export const listenspeicher = {
  /**
   * Die Liste, wie sie beim letzten Besuch war – ob sie noch stimmt, ist offen.
   *
   * @returns `undefined`, wenn keine da ist oder dieser Besuch sie schon geladen hat.
   */
  async vomLetztenBesuch<T>(name: string, spalten: string): Promise<T | undefined> {
    if (geladen.has(name)) return undefined;
    const eintrag = await geraet.lesen<Eintrag>("listen", name);
    // Eine zweite Anfrage kann sie inzwischen schon frisch geladen haben.
    if (eintrag?.spalten !== spalten || geladen.has(name)) return undefined;
    geladen.set(name, eintrag);
    return eintrag.liste as T;
  },

  async lies<T>(name: string, stand: string, spalten: string): Promise<T | undefined> {
    const eintrag = geladen.get(name) ?? await geraet.lesen<Eintrag>("listen", name);
    if (eintrag?.stand !== stand || eintrag.spalten !== spalten) return undefined;
    geladen.set(name, eintrag);
    return eintrag.liste as T;
  },

  /** Ohne Platz auf dem Gerät bleibt die Liste nur bis zum Schließen der Seite. */
  async merke(name: string, stand: string, spalten: string, liste: unknown): Promise<void> {
    const eintrag: Eintrag = { stand, spalten, liste };
    geladen.set(name, eintrag);
    await geraet.auftrag("listen", "readwrite", (s) => s.put(eintrag, name)).catch(() => undefined);
  },

  async leeren(): Promise<void> {
    geladen.clear();
    await geraet.auftrag("listen", "readwrite", (s) => s.clear()).catch(() => undefined);
  },
};
