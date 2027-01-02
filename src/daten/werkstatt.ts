import { supabase } from "@/integrations/supabase/client";
import type { Database, Tables } from "@/integrations/supabase/types";
import { entferneDateien, ladeKurzadressen, legeDateiMitEintragAb } from "@/daten/ablage";
import { alleZeilen } from "@/lib/alleZeilen";
import { sichererName } from "@/lib/dateiname";
import { invokeFunction } from "@/lib/functionError";
import { ausJson } from "@/lib/json";
import { ordnerMitWeg } from "@/daten/quellen";

/** Datenzugriff für die Bücherwerkstatt: Anträge auf Bücher und 3D-Objekte der Wissensbibliothek. */

/** Der Stand eines Antrags. Was zwischen ihnen möglich ist, prüft `library_request_move` in der Datenbank. */
export type Stand =
  | "draft" | "requested" | "postponed" | "declined" | "waiting" | "building"
  | "review" | "revising" | "second_reading" | "approved" | "published";
export type Antragsart = "book" | "model";

/** Ein Antrag, wie ihn jedes Mitglied in der Liste sieht. */
export type Vorgang =
  Omit<Database["public"]["Functions"]["library_request_list"]["Returns"][number],
    "kind" | "status" | "dates" | "period" | "requested_by" | "requester_name" | "second_reader" | "reader_name" | "presentation_id" | "plate_id">
  & {
    kind: Antragsart;
    status: Stand;
    /** Wann der Antrag in welchen Stand kam. */
    dates: Partial<Record<Stand, string>>;
    period: string | null;
    requested_by: string | null;
    requester_name: string | null;
    second_reader: string | null;
    reader_name: string | null;
    presentation_id: string | null;
    plate_id: string | null;
  };

export type Herkunft = "own" | "other" | "unknown";
export type Personen = "none" | "agreed" | "open";
export type Antragsdatei = Omit<Tables<"library_request_files">, "origin" | "people"> & { origin: Herkunft | null; people: Personen | null };
export type Anmerkung = Tables<"library_request_notes">;
export type Rueckfrage = Tables<"library_request_questions">;
export type Besorgung = Tables<"library_request_books">;

/** Der ganze Antrag mit allem, was daran hängt. Nur für Beteiligte. */
export interface Antrag extends Omit<Tables<"library_requests">, "kind" | "status"> {
  kind: Antragsart;
  status: Stand;
  dateien: Antragsdatei[];
  anmerkungen: Anmerkung[];
  rueckfragen: Rueckfrage[];
  besorgungen: Besorgung[];
}

/** Was das Mitglied an seinem Antrag selbst schreibt. */
export type Antragsangaben = Pick<Tables<"library_requests">,
  "title" | "question" | "period" | "source_ids" | "wanted_sources" | "links" | "models" | "note" | "measures" | "belongs_to" | "step">;

/** Eine Quelle der Sammlung zum Ankreuzen. */
export interface Wahlquelle {
  id: string;
  titel: string;
  epoche: string;
  /** Der Weg ihres Ordners, „Kleidung / Schuhe“. */
  ordner: string;
  inhalt: string;
}

export const werkstattSchluessel = {
  alle: ["werkstatt"] as const,
  liste: () => ["werkstatt", "liste"] as const,
  antrag: (id: string) => ["werkstatt", "antrag", id] as const,
  vorschau: (pfade: string[]) => ["werkstatt", "vorschau", pfade] as const,
  quellen: () => ["werkstatt", "quellen"] as const,
};

const ABLAGE = "library-requests";

export async function ladeVorgaenge(): Promise<Vorgang[]> {
  const { data, error } = await supabase.rpc("library_request_list");
  if (error) throw error;
  return (data ?? []).map((z) => ({ ...z, kind: z.kind as Antragsart, status: z.status as Stand, dates: ausJson<Vorgang["dates"]>(z.dates) }));
}

/** @returns `null`, wenn es den Antrag nicht gibt oder er die Person nichts angeht. */
export async function ladeAntrag(id: string): Promise<Antrag | null> {
  const { data, error } = await supabase
    .from("library_requests")
    .select("*, dateien:library_request_files(*), anmerkungen:library_request_notes(*), rueckfragen:library_request_questions(*), besorgungen:library_request_books(*)")
    .eq("id", id)
    .order("created_at", { referencedTable: "library_request_files" })
    .order("created_at", { referencedTable: "library_request_notes" })
    .order("asked_at", { referencedTable: "library_request_questions" })
    .order("created_at", { referencedTable: "library_request_books" })
    .maybeSingle();
  if (error) throw error;
  return data as Antrag | null;
}

export async function legeAntragAn(art: Antragsart): Promise<string> {
  const { data, error } = await supabase.from("library_requests").insert({ kind: art }).select("id").single();
  if (error) throw error;
  return data.id;
}

export async function speichereAngaben(id: string, angaben: Partial<Antragsangaben>): Promise<void> {
  const { data, error } = await supabase.from("library_requests").update(angaben).eq("id", id).select("id");
  if (error) throw error;
  if (!data.length) throw new Error("Der Antrag lässt sich nicht mehr ändern. Lade die Seite neu.");
}

/** Löscht einen Antrag, der noch nicht freigegeben ist, samt seinen Dateien. */
export async function zieheZurueck(id: string): Promise<void> {
  const { data: dateien } = await supabase.from("library_request_files").select("path").eq("request_id", id);
  const { data, error } = await supabase.from("library_requests").delete().eq("id", id).select("id");
  if (error) throw error;
  if (!data.length) throw new Error("Der Antrag ist inzwischen freigegeben und lässt sich nicht mehr zurückziehen.");
  await entferneDateien(ABLAGE, (dateien ?? []).map((d) => d.path));
}

/** In diesen Ständen wartet der Antrag auf die Werkstatt. */
const WERKSTATT_IST_DRAN: readonly Stand[] = ["requested", "waiting", "revising"];

/**
 * Bringt einen Antrag in den nächsten Stand.
 *
 * @param notiz Der Grund beim Zurückstellen und Ablehnen, die Anmerkung zu einem 3D-Objekt.
 * @param gegenleser Wer gegenlesen soll.
 */
export async function bringeWeiter({ id, zu, notiz, gegenleser }: { id: string; zu: Stand; notiz?: string; gegenleser?: string }): Promise<void> {
  const { error } = await supabase.rpc("library_request_move", { _id: id, _to: zu, _note: notiz, _reader: gegenleser });
  if (error) throw error;
  if (WERKSTATT_IST_DRAN.includes(zu)) weckeWerkstatt(id);
}

/** Startet die Werkstatt für einen Antrag. */
export async function starteWerkstatt(id: string): Promise<void> {
  const { geweckt, grund } = await invokeFunction<{ geweckt: boolean; grund?: string }>("werkstatt-wecken", { body: { id } });
  if (!geweckt) throw new Error(grund === "zu oft" ? "Das war in der letzten Stunde schon oft genug. Versuch es später noch einmal." : `Claude ließ sich nicht starten (${grund ?? "keine Antwort"}).`);
}

/**
 * Sagt der Werkstatt, dass etwas für sie bereitliegt. Ohne await und
 * Fehlerbehandlung: Der Stand steht schon in der Datenbank, und einmal am Tag
 * sieht sie auch von selbst nach.
 */
function weckeWerkstatt(id: string): void {
  void starteWerkstatt(id).catch(() => undefined);
}

export async function merkeKapitel({ id, kapitel, passt }: { id: string; kapitel: number; passt: boolean }): Promise<void> {
  const { error } = await supabase.rpc("library_request_pass", { _id: id, _chapter: kapitel, _passes: passt });
  if (error) throw error;
}

export async function beantworte({ id, frage, antwort }: { id: string; frage: string; antwort: string }): Promise<void> {
  const { error } = await supabase.rpc("library_request_answer", { _question_id: frage, _answer: antwort });
  if (error) throw error;
  weckeWerkstatt(id);
}

export async function uebernimmBesorgung({ id, ja }: { id: string; ja: boolean }): Promise<void> {
  const { error } = await supabase.rpc("library_request_take_book", { _book_id: id, _take: ja });
  if (error) throw error;
}

const pfadFuer = (mitglied: string, antrag: string, datei: File) => `${mitglied}/${antrag}/${crypto.randomUUID()}_${sichererName(datei.name)}`;

/** Legt eine Datei zum Antrag oder zu einer Anmerkung. */
export async function legeDateiBei({ antrag, mitglied, datei, bild, herkunft, personen, anmerkung }: {
  antrag: string;
  mitglied: string;
  datei: File;
  bild: boolean;
  herkunft?: Herkunft | null;
  personen?: Personen | null;
  anmerkung?: string;
}): Promise<void> {
  const pfad = pfadFuer(mitglied, antrag, datei);
  await legeDateiMitEintragAb(ABLAGE, pfad, datei, async () => {
    const { error } = await supabase.from("library_request_files").insert({
      request_id: antrag, note_id: anmerkung, path: pfad, name: datei.name.slice(-300), size: datei.size, is_image: bild, origin: herkunft, people: personen,
    });
    if (error) throw error;
  });
}

export async function beschreibeDateien({ ids, ...angaben }: { ids: string[]; origin?: Herkunft; people?: Personen }): Promise<void> {
  const { error } = await supabase.from("library_request_files").update(angaben).in("id", ids);
  if (error) throw error;
}

export async function nimmDateiHeraus(datei: Pick<Antragsdatei, "id" | "path">): Promise<void> {
  const { error } = await supabase.from("library_request_files").delete().eq("id", datei.id);
  if (error) throw error;
  await entferneDateien(ABLAGE, [datei.path]);
}

export const ladeVorschaubilder = (pfade: string[]) => ladeKurzadressen(ABLAGE, pfade);

/** Schreibt eine Anmerkung zu einem Kapitel, auf Wunsch zu einer Stelle darin und mit einer Datei. */
export async function merkeAn({ antrag, mitglied, kapitel, stelle, text, datei, bild = false }: {
  antrag: string;
  mitglied: string;
  kapitel: number;
  /** Der Wortlaut der Stelle. */
  stelle: string | null;
  text: string;
  datei?: File;
  bild?: boolean;
}): Promise<void> {
  const { data, error } = await supabase.from("library_request_notes").insert({ request_id: antrag, chapter: kapitel, passage: stelle, body: text }).select("id").single();
  if (error) throw error;
  if (datei) await legeDateiBei({ antrag, mitglied, datei, bild, anmerkung: data.id });
}

export async function loescheAnmerkung(anmerkung: Pick<Anmerkung, "id">, dateien: Pick<Antragsdatei, "path">[]): Promise<void> {
  const { error } = await supabase.from("library_request_notes").delete().eq("id", anmerkung.id);
  if (error) throw error;
  await entferneDateien(ABLAGE, dateien.map((d) => d.path));
}

/** Alle Quellen der Sammlung, nach Ordnern sortiert. */
export async function ladeWahlquellen(): Promise<Wahlquelle[]> {
  const [quellen, ordner] = await Promise.all([
    alleZeilen<Pick<Tables<"sources">, "id" | "title" | "epoch" | "content" | "folder_id">>((von, bis) =>
      supabase.from("sources").select("id, title, epoch, content, folder_id", { count: "exact" }).order("title").order("id").range(von, bis)),
    supabase.from("source_folders").select("id, name, parent_id"),
  ]);
  if (ordner.error) throw ordner.error;
  const wege = new Map(ordnerMitWeg(ordner.data).map((o) => [o.id, o.weg]));
  return quellen
    .map((q) => ({ id: q.id, titel: q.title, epoche: q.epoch, ordner: (q.folder_id && wege.get(q.folder_id)) || "Ohne Ordner", inhalt: q.content ?? "" }))
    .sort((a, b) => a.ordner.localeCompare(b.ordner, "de") || a.titel.localeCompare(b.titel, "de", { numeric: true }));
}
