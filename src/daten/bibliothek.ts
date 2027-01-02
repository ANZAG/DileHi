import { supabase } from "@/integrations/supabase/client";
import type { Tables, TablesInsert, TablesUpdate } from "@/integrations/supabase/types";
import { gastSchluessel, liesFreigabe, type Freigabeteil } from "@/daten/bibliothekFreigabe";
import { alleZeilen, type Seitenabfrage } from "@/lib/alleZeilen";
import type { Art, Eintrag, Meldung } from "@/lib/bibliothekDateien";
import { alsJson, ausJson } from "@/lib/json";
import { invokeFunction } from "@/lib/functionError";
import type { Kapiteltext } from "@/lib/bibliothekKapitel";
import { listenspeicher } from "@/lib/listenspeicher";
import type { Bild, Darstellung, Fundstelle, Karte, Quelle, Seite, Tafel, Thema, Treffer } from "@/lib/bibliothek";

/**
 * Datenzugriff für die Wissensbibliothek.
 *
 * Die Schnittstellen (Karte, Thema, Quelle …) und die Abfragen, die mehrere
 * Seiten teilen, stehen in `hooks/useBibliothek.ts`; hier steht, was mit der
 * Datenbank spricht. Bilder und 3D-Modelle kommen aus SharePoint über die Edge Function
 * `library-files` – das bleibt bei den Seiten.
 */

export type Verweis = Pick<Fundstelle, "card_id" | "source_id" | "plate_id" | "page" | "pointer_image" | "page_image">;
export type Verlaufseintrag = Pick<
  Tables<"library_history">,
  "id" | "table_name" | "entry_id" | "operation" | "changed_at"
>;
export type Ablage = { site_url: string | null; folder: string };

export const bibliothekSchluessel = {
  alle: ["bibliothek"] as const,
  darstellungen: () => ["bibliothek", "darstellungen"] as const,
  seiten: () => ["bibliothek", "seiten"] as const,
  karten: () => ["bibliothek", "karten"] as const,
  themen: () => ["bibliothek", "themen"] as const,
  kapitel: () => ["bibliothek", "kapitel"] as const,
  /** Eine Karte mit Text und Fundstellen. */
  karte: (id: string | undefined) => ["bibliothek", "karte", id] as const,
  quellen: () => ["bibliothek", "quellen"] as const,
  tafeln: () => ["bibliothek", "tafeln"] as const,
  verweise: () => ["bibliothek", "verweise"] as const,
  bilder: () => ["bibliothek", "bilder"] as const,
  suche: (begriff: string) => ["bibliothek", "suche", begriff] as const,
  /** Die kurz gültige Adresse eines Bildes in SharePoint. */
  adresse: (pfad: string | null, groesse: string) => ["bibliothek", "adresse", pfad, groesse] as const,
  /** Die Datei eines 3D-Modells. */
  modell: (pfad: string) => ["bibliothek", "modell", pfad] as const,
  verlauf: () => ["bibliothek", "verlauf"] as const,
  ablage: () => ["bibliothek", "ablage"] as const,
  /** Die Quellensammlung in Kurzform – zum Verknüpfen einer Quelle der Bibliothek. */
  quellensammlung: () => ["bibliothek", "quellensammlung"] as const,
};

/**
 * Die Bibliothek hält vieles in JSON-Spalten (Ebenen, Kapitel, Baum, Rahmen …)
 * und Text mit festem Wertevorrat (Stufe, Status, Rechte). Der erzeugte Typ
 * kennt davon nur `Json` und `string`; die Form steht in den Schnittstellen.
 * `holen` und `alle` sind die beiden Stellen, an denen eine Zeile als ihr
 * Anwendungstyp gilt. Tabelle, Spalten und Sortierung prüft der Compiler
 * vorher an der Abfrage selbst.
 */
type Antwort = { data: unknown; error: { message: string } | null };

const holen = async <T>(abfrage: PromiseLike<Antwort>): Promise<T> => {
  const { data, error } = await abfrage;
  if (error) throw error;
  return data as T;
};

/**
 * Ganze Listen immer seitenweise: Supabase liefert je Abfrage höchstens 1000
 * Zeilen, ohne Fehler. Die Sortierung endet jeweils auf der Kennung, damit
 * keine Zeile zwischen zwei Seiten verloren geht. Die Abfrage muss
 * `count: "exact"` anfordern.
 */
const alle = <T>(abfrage: (von: number, bis: number) => PromiseLike<Antwort & { count?: number | null }>) =>
  alleZeilen<T>(abfrage as Seitenabfrage<T>);

/** Mitglieder lesen aus den Tabellen, Gäste denselben Teil über ihren Freigabelink. */
async function lesen<T>(teil: Freigabeteil, ausTabelle: () => Promise<T>, filter?: string): Promise<T> {
  const token = await gastSchluessel();
  return token ? liesFreigabe<T>(token, teil, filter) : ausTabelle();
}

let standAnfrage: Promise<Record<string, string> | null> | null = null;

/**
 * Der Stand jeder Liste in der Datenbank. Fragen mehrere Listen zugleich, geht
 * eine Anfrage hinaus.
 *
 * @returns `null`, wenn er sich nicht ermitteln lässt; dann wird ohne ihn geladen.
 */
function ladeStand(): Promise<Record<string, string> | null> {
  standAnfrage ??= holen<Record<string, string>>(supabase.rpc("library_version"))
    .catch(() => null)
    .finally(() => { standAnfrage = null; });
  return standAnfrage;
}

/** Nimmt die geltende Liste entgegen, wenn die vom letzten Besuch nicht mehr stimmt. */
type Nachreichen<T> = (liste: T) => void;

/**
 * Liest eine ganze Liste – vom Gerät, solange sich in der Datenbank nichts
 * geändert hat. Bei Gästen bleibt nichts auf dem Gerät: Ihr Link kann enden.
 *
 * @param nachreichen Beim ersten Mal seit dem Öffnen der Seite kommt die Liste
 *   vom letzten Besuch sofort; hat sie sich geändert, folgt hierüber die neue.
 */
const liste = <T>(teil: Freigabeteil, spalten: string, ausTabelle: () => Promise<T[]>, nachreichen: Nachreichen<T[]>) =>
  lesen(teil, async () => {
    const geltende = async (): Promise<T[]> => {
      // Der Stand muss vor den Zeilen gelesen sein. Umgekehrt gälte eine alte
      // Liste als neu, wenn dazwischen jemand etwas ändert.
      const stand = (await ladeStand())?.[teil];
      if (!stand) return ausTabelle();
      const gemerkt = await listenspeicher.lies<T[]>(teil, stand, spalten);
      if (gemerkt) return gemerkt;
      const zeilen = await ausTabelle();
      // Wer sich beim Laden abmeldet, soll nichts auf dem Gerät zurücklassen.
      const { data: { session } } = await supabase.auth.getSession();
      if (session) void listenspeicher.merke(teil, stand, spalten, zeilen);
      return zeilen;
    };

    const vorige = await listenspeicher.vomLetztenBesuch<T[]>(teil, spalten);
    if (!vorige) return geltende();
    // Scheitert die Prüfung, etwa ohne Netz, bleibt die vorige Liste stehen.
    void geltende().then((neu) => { if (neu !== vorige) nachreichen(neu); }, () => undefined);
    return vorige;
  });

const KARTENSPALTEN =
  "id, presentation_id, area, statement, grade, grade_note, level, valid_for, keywords, topics, roles, status, as_of, updated_at";
const VERWEISSPALTEN = "card_id, source_id, plate_id, page, pointer_image, page_image";
const BILDSPALTEN = "path, width, height";

export const ladeDarstellungen = (nachreichen: Nachreichen<Darstellung[]>) =>
  liste("presentations", "*", () => alle<Darstellung>((von, bis) =>
    supabase.from("library_presentations").select("*", { count: "exact" }).order("sort_order").order("id").range(von, bis),
  ), nachreichen);

export const ladeSeiten = (nachreichen: Nachreichen<Seite[]>) =>
  liste("pages", "*", () => alle<Seite>((von, bis) =>
    supabase
      .from("library_pages")
      .select("*", { count: "exact" })
      .order("sort_order")
      .order("title")
      .order("slug")
      .range(von, bis),
  ), nachreichen);

/** Alle Karten, ohne Text. Für Übersichten und Zählungen; bei einigen Hundert Karten billig. */
export const ladeKarten = (nachreichen: Nachreichen<Karte[]>) =>
  liste("cards", KARTENSPALTEN, () => alle<Karte>((von, bis) =>
    supabase.from("library_cards").select(KARTENSPALTEN, { count: "exact" }).order("id").range(von, bis),
  ), nachreichen);

/** Alle Themenseiten, mit Text: Die Seiten brauchen ihn für „gehört zu“, Offen und Prüfliste. */
export const ladeThemen = (nachreichen: Nachreichen<Thema[]>) =>
  liste("topics", "*", () => alle<Thema>((von, bis) =>
    supabase
      .from("library_topics")
      .select("*", { count: "exact" })
      .order("chapter")
      .order("sort_order")
      .order("title")
      .order("id")
      .range(von, bis),
  ), nachreichen);

/** Die ausgearbeiteten Kapitel. Entwürfe gibt die Datenbank nur Pflegenden. */
export const ladeKapitel = (nachreichen: Nachreichen<Kapiteltext[]>) =>
  liste("chapters", "*", () => alle<Kapiteltext>((von, bis) =>
    supabase.from("library_chapters").select("*", { count: "exact" }).order("presentation_id").order("chapter").range(von, bis),
  ), nachreichen);

/** Eine Karte mit Text und Fundstellen. */
export const ladeKarte = (id: string) =>
  lesen<{ karte: Karte | null; fundstellen: Fundstelle[] }>("card", async () => {
    const [karte, fundstellen] = await Promise.all([
      holen<Karte | null>(supabase.from("library_cards").select("*").eq("id", id).maybeSingle()),
      holen<Fundstelle[]>(supabase.from("library_findings").select("*").eq("card_id", id).order("position")),
    ]);
    return { karte, fundstellen };
  }, id);

export const ladeBibliotheksquellen = (nachreichen: Nachreichen<Quelle[]>) =>
  liste("sources", "*", () => alle<Quelle>((von, bis) =>
    supabase.from("library_sources").select("*", { count: "exact" }).order("title").order("id").range(von, bis),
  ), nachreichen);

export const ladeTafeln = (nachreichen: Nachreichen<Tafel[]>) =>
  liste("plates", "*", () => alle<Tafel>((von, bis) =>
    supabase.from("library_plates").select("*", { count: "exact" }).order("id").range(von, bis),
  ), nachreichen);

/** Welche Fundstelle auf welche Quelle oder Tafel verweist – für „zitiert in“ und den Filter nach Darstellung. */
export const ladeVerweise = (nachreichen: Nachreichen<Verweis[]>) =>
  liste("references", VERWEISSPALTEN, () => alle<Verweis>((von, bis) =>
    supabase
      .from("library_findings")
      .select(VERWEISSPALTEN, { count: "exact" })
      .order("id")
      .range(von, bis),
  ), nachreichen);

/** Die verzeichneten Bilder und 3D-Modelle, nach ihrem Pfad. */
export async function ladeBilder(nachreichen: Nachreichen<Map<string, Bild>>): Promise<Map<string, Bild>> {
  const nachPfad = (bilder: Bild[]) => new Map(bilder.map((b) => [b.path, b]));
  return nachPfad(await liste("images", BILDSPALTEN, () => alle<Bild>((von, bis) =>
    supabase.from("library_images").select(BILDSPALTEN, { count: "exact" }).order("path").range(von, bis),
  ), (neu) => nachreichen(nachPfad(neu))));
}

export const sucheInBibliothek = (begriff: string) =>
  lesen("search", () => holen<Treffer[]>(supabase.rpc("library_search", { _q: begriff })), begriff);

/** Die letzten 25 Änderungen, neueste zuerst. */
export async function ladeVerlauf(): Promise<Verlaufseintrag[]> {
  const { data, error } = await supabase
    .from("library_history")
    .select("id, table_name, entry_id, operation, changed_at")
    .order("id", { ascending: false })
    .limit(25);
  if (error) throw error;
  return data ?? [];
}

/** Alle Quellen der Quellensammlung in Kurzform, nach Titel. */
export async function ladeQuellensammlungKurz(): Promise<Pick<Tables<"sources">, "id" | "title" | "epoch">[]> {
  const { data, error } = await supabase.from("sources").select("id, title, epoch").order("title");
  if (error) throw error;
  return data ?? [];
}

/**
 * Spielt Einträge aus dem Ordner der Reihe nach ein.
 *
 * @returns Die abgelehnten, je mit Grund.
 */
export async function spieleEintraegeEin(eintraege: Eintrag[]): Promise<Meldung[]> {
  const { data, error } = await supabase.rpc("library_import_batch", { _entries: alsJson(eintraege) });
  if (error) throw error;
  return ausJson<Meldung[]>(data);
}

export async function verzeichneBilder(zeilen: TablesInsert<"library_images">[]): Promise<void> {
  const { error } = await supabase.from("library_images").upsert(zeilen);
  if (error) throw error;
}

/**
 * Lässt zu neuen und geänderten Bildern gleich die Vorschaubilder anlegen.
 * Klappt das nicht, holt es der Zeitplan nach; das Einlesen gilt trotzdem.
 */
export async function stosseVorschaubilderAn(): Promise<void> {
  await invokeFunction("library-files", { body: { action: "vorschaubilder" } }).catch(() => undefined);
}

export async function trageBilderAus(pfade: string[]): Promise<void> {
  const { error } = await supabase.from("library_images").delete().in("path", pfade);
  if (error) throw error;
}

/**
 * Einen Eintrag aus seiner Tabelle löschen. Je Art eine eigene Zeile statt
 * Tabelle und Spalte als Text: Nur so prüft der Compiler beide Namen.
 */
const LOESCHEN: Record<Art, (id: string) => PromiseLike<{ error: { message: string } | null }>> = {
  darstellung: (id) => supabase.from("library_presentations").delete().eq("id", id),
  seite: (id) => supabase.from("library_pages").delete().eq("slug", id),
  quelle: (id) => supabase.from("library_sources").delete().eq("id", id),
  bild: (id) => supabase.from("library_plates").delete().eq("id", id),
  thema: (id) => supabase.from("library_topics").delete().eq("id", id),
  karte: (id) => supabase.from("library_cards").delete().eq("id", id),
  kapitel: (id) => supabase.from("library_chapters").delete().eq("id", id),
};

export async function loescheEintrag(art: Art, id: string): Promise<void> {
  const { error } = await LOESCHEN[art](id);
  if (error) throw error;
}

/** Verbindet eine Quelle der Bibliothek mit der Quellensammlung und der öffentlichen Quellenangabe. */
export async function verknuepfeQuelle(
  quelleId: string,
  werte: Pick<TablesUpdate<"library_sources">, "collection_source_id" | "public_source_id">,
): Promise<void> {
  const { error } = await supabase.from("library_sources").update(werte).eq("id", quelleId);
  if (error) throw error;
}

export async function ladeAblage(): Promise<Ablage> {
  const { data, error } = await supabase.from("library_settings").select("site_url, folder").maybeSingle();
  if (error) throw error;
  return data ?? { site_url: null, folder: "Bibliothek" };
}

export async function speichereAblage(ablage: Ablage): Promise<void> {
  const { error } = await supabase.from("library_settings").update(ablage).eq("id", true);
  if (error) throw error;
}
