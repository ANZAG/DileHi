import { useQuery } from "@tanstack/react-query";
import { ladeMenuezeilen, ladeSeitenadressen, websiteSchluessel } from "@/daten/website";
import { vorabzug } from "@/lib/vorabzug";
import { sicheresZiel } from "@/lib/linkziel";

export interface MenuEintrag {
  /** Die Zeile in site_menu – daran hängt die Übersetzung des Namens. */
  id?: string;
  path: string;
  label: string;
  opensNew?: boolean;
  children?: MenuEintrag[];
}

/**
 * Was unter einem Menüpunkt mit Unterpunkten aufklappt.
 *
 * Der Punkt selbst steht mit darin – er zeigt auf eine eigene Seite, und die
 * soll erreichbar bleiben, obwohl ein Klick auf ihn nur aufklappt. Außer ein
 * Unterpunkt führt schon dorthin: Dann stünde dieselbe Seite zweimal in der
 * Liste, einmal unter falschem Namen.
 */
export function aufgeklappt(eintrag: MenuEintrag): MenuEintrag[] {
  const kinder = eintrag.children ?? [];
  return kinder.some((k) => k.path === eintrag.path) ? kinder : [eintrag, ...kinder];
}

/**
 * Wo ein Eintrag erscheint. Die Kopfzeile wird im Fußbereich als Spalte
 * „Navigation“ gespiegelt – deshalb gibt es dafür keinen eigenen Bereich.
 */
export type MenuBereich = "header" | "footer_legal";

interface Zeile {
  id: string;
  label: string;
  page_id: string | null;
  href: string | null;
  parent_id: string | null;
  sort_order: number;
  is_visible: boolean;
  opens_new: boolean;
  /** In der Datenbank Text; verglichen wird nur mit den bekannten Bereichen. */
  area: string | null;
}

/**
 * Solange die Datenbank leer ist oder die Abfrage scheitert.
 *
 * Nur die Startseite, denn nur die gibt es in jeder Installation.
 */
const FALLBACK: Record<MenuBereich, MenuEintrag[]> = {
  header: [{ path: "/", label: "Startseite" }],
  // Hier ist der Notnagel nicht nur Bequemlichkeit: Ohne erreichbares
  // Impressum ist die Seite abmahnfähig. Wer die Einträge bewusst löscht,
  // bekommt sie deshalb zurück.
  footer_legal: [
    { path: "/impressum", label: "Impressum" },
    { path: "/datenschutz", label: "Datenschutz" },
  ],
};

/**
 * Aus den Zeilen der Tabelle das Menü bauen – geteilt von der Abfrage und
 * dem Stand vom Bauen (siehe `vorabzug`).
 */
function menueBauen(zeilen: Zeile[], seiten: Map<string, string>): Record<MenuBereich, MenuEintrag[]> {
  const zuEintrag = (z: Zeile): MenuEintrag | null => {
    const path = z.page_id ? seiten.get(z.page_id) : sicheresZiel(z.href);
    // Ein Menüpunkt ohne Ziel ist ein Link ins Leere – lieber weglassen.
    if (!path) return null;
    return { id: z.id, path, label: z.label, opensNew: z.opens_new };
  };

  const bauen = (fuer: MenuBereich): MenuEintrag[] => {
    // Steht die Spalte noch nicht in der Datenbank (Migration nicht
    // eingespielt), gilt alles als Kopfzeile.
    const eigene = zeilen.filter((z) => (z.area ?? "header") === fuer);
    return eigene
      .filter((z) => !z.parent_id)
      .map((z) => {
        const eintrag = zuEintrag(z);
        if (!eintrag) return null;
        const kinder = eigene
          .filter((k) => k.parent_id === z.id)
          .map(zuEintrag)
          .filter((k): k is MenuEintrag => k !== null);
        return kinder.length > 0 ? { ...eintrag, children: kinder } : eintrag;
      })
      .filter((e): e is MenuEintrag => e !== null);
  };

  return { header: bauen("header"), footer_legal: bauen("footer_legal") };
}

/**
 * Das Menü aus der Datenbank.
 *
 * Einträge zeigen entweder auf eine Seite aus site_pages (page_id) oder auf
 * eine feste Adresse (href).
 *
 * Alle Bereiche kommen aus einer Abfrage: Ruft das Layout den Hook zweimal
 * auf, fasst react-query das über den gleichen Schlüssel zusammen.
 */
export function useSiteMenu(bereich: MenuBereich = "header"): MenuEintrag[] {
  const { data } = useQuery({
    queryKey: websiteSchluessel.menueFertig(),
    queryFn: async (): Promise<Record<MenuBereich, MenuEintrag[]>> => {
      const data = await ladeMenuezeilen();

      const zeilen = data.filter((z) => z.is_visible);
      const seitenIds = zeilen.map((z) => z.page_id).filter((v): v is string => !!v);
      const seiten = await ladeSeitenadressen(seitenIds);

      return menueBauen(zeilen, seiten);
    },
    // Der Stand vom Bauen, damit das Menü nicht erst als Notnagel erscheint.
    initialData: () => {
      const v = vorabzug()?.menue;
      if (!v || !Array.isArray(v.zeilen)) return undefined;
      const zeilen = (v.zeilen as Zeile[]).filter((z) => z.is_visible);
      return menueBauen(zeilen, new Map(Object.entries(v.seiten ?? {})));
    },
    initialDataUpdatedAt: 0,
    staleTime: 60 * 60 * 1000,
    retry: 1,
  });

  const eintraege = data?.[bereich] ?? [];
  return eintraege.length > 0 ? eintraege : FALLBACK[bereich];
}
