// Prüfen und Umrechnen der Eingaben, die Claude den Werkzeugen gibt. Ohne
// Deno- oder Supabase-Importe, damit die Tests es direkt laden.

const ZEITZONE = "Europe/Berlin";

/** Der Abstand der Berliner Uhr zu UTC in Millisekunden, zu einem Zeitpunkt. */
function berlinerAbstand(zeitpunkt: number): number {
  const teile = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: ZEITZONE, hourCycle: "h23",
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit",
    }).formatToParts(new Date(zeitpunkt)).map((t) => [t.type, t.value]),
  );
  const alsUtc = Date.UTC(+teile.year, +teile.month - 1, +teile.day, +teile.hour, +teile.minute, +teile.second);
  return alsUtc - Math.floor(zeitpunkt / 1000) * 1000;
}

/**
 * Ein Datum mit Uhrzeit, wie es in Berlin auf der Uhr steht, als ISO-Zeitpunkt.
 *
 * Die Termine des Vereins entstehen sonst im Browser, also in Ortszeit;
 * Claude rechnet nicht in Zeitzonen und soll es auch nicht müssen.
 *
 * @param datum   „JJJJ-MM-TT“
 * @param uhrzeit „HH:MM“ oder „HH:MM:SS“
 * @throws Bei einem Datum oder einer Uhrzeit in anderer Form.
 */
export function berlinerZeit(datum: string, uhrzeit = "00:00"): string {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(datum);
  const u = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(uhrzeit);
  if (!d) throw new Error(`Datum „${datum}“ bitte als JJJJ-MM-TT angeben`);
  if (!u) throw new Error(`Uhrzeit „${uhrzeit}“ bitte als HH:MM angeben`);
  const geschaetzt = Date.UTC(+d[1], +d[2] - 1, +d[3], +u[1], +u[2], +(u[3] ?? 0));
  // Zweimal, weil der Abstand an den Tagen der Zeitumstellung vom
  // Ergebnis selbst abhängt.
  let zeitpunkt = geschaetzt - berlinerAbstand(geschaetzt);
  zeitpunkt = geschaetzt - berlinerAbstand(zeitpunkt);
  const ergebnis = new Date(zeitpunkt);
  if (Number.isNaN(ergebnis.getTime())) throw new Error(`Datum „${datum}“ gibt es nicht`);
  return ergebnis.toISOString();
}

/** Der Tag eines Zeitpunkts in Berlin, als „JJJJ-MM-TT“. */
export function berlinerDatum(zeitpunkt: Date): string {
  // en-CA schreibt das Datum in genau dieser Form.
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZEITZONE }).format(zeitpunkt);
}

/** Ein Zeitpunkt, wie ihn ein Mitglied in Berlin lesen würde, z. B. „12.04.2027, 10:00“. */
export function alsBerlinerZeit(iso: string, ganztags = false): string {
  return new Intl.DateTimeFormat("de-DE", {
    timeZone: ZEITZONE,
    day: "2-digit", month: "2-digit", year: "numeric",
    ...(ganztags ? {} : { hour: "2-digit", minute: "2-digit" }),
  }).format(new Date(iso));
}

/**
 * Ein Pflichtfeld aus Text, getrimmt.
 *
 * @throws Wenn es fehlt, leer oder zu lang ist.
 */
export function text(eingabe: Record<string, unknown>, feld: string, hoechstens: number): string {
  const wert = typeof eingabe[feld] === "string" ? (eingabe[feld] as string).trim() : "";
  if (!wert) throw new Error(`„${feld}“ fehlt`);
  if (wert.length > hoechstens) throw new Error(`„${feld}“ ist länger als ${hoechstens} Zeichen`);
  return wert;
}

/** Wie `text`, aber ohne Angabe `null`. */
export function textOderNichts(eingabe: Record<string, unknown>, feld: string, hoechstens: number): string | null {
  const roh = eingabe[feld];
  if (roh === undefined || roh === null || (typeof roh === "string" && !roh.trim())) return null;
  return text(eingabe, feld, hoechstens);
}

/** Ein Baustein, wie ihn der Seiteneditor speichert. */
interface Baustein { type: string; props: { id: string } & Record<string, unknown> }

/**
 * Prüft, ob etwas die Form hat, die der Seiteneditor erwartet
 * (`{ content: Baustein[], root: {} }`).
 *
 * @returns Eine Fehlermeldung für Claude oder `null`, wenn alles passt.
 */
export function pruefeSeitendaten(daten: unknown): string | null {
  if (!daten || typeof daten !== "object" || Array.isArray(daten)) {
    return "„inhalt“ muss ein Objekt mit „content“ und „root“ sein, wie es „seite_lesen“ liefert";
  }
  const { content, root } = daten as { content?: unknown; root?: unknown };
  if (!Array.isArray(content)) return "„content“ muss eine Liste von Bausteinen sein";
  if (!root || typeof root !== "object") return "„root“ fehlt";
  const ids = new Set<string>();
  for (const [i, b] of content.entries()) {
    const baustein = b as Partial<Baustein>;
    if (typeof baustein?.type !== "string" || !baustein.props || typeof baustein.props.id !== "string") {
      return `Baustein ${i + 1} braucht „type“ und „props.id“`;
    }
    if (ids.has(baustein.props.id)) return `Die id „${baustein.props.id}“ steht zweimal da`;
    ids.add(baustein.props.id);
  }
  // Eine Seite dieser Größe hat bislang niemand gebaut; mehr deutet auf
  // eingefügte Bilddaten oder eine Schleife hin.
  if (JSON.stringify(daten).length > 1_000_000) return "Der Inhalt ist größer als 1 MB";
  return null;
}

/**
 * Ob zwei Seitenstände dieselben Bausteine in derselben Reihenfolge haben.
 *
 * Wer nur Inhalte pflegen darf, kann im Editor Texte ändern, aber nichts
 * einfügen, verschieben oder löschen; dasselbe gilt hier.
 */
export function gleicherAufbau(alt: unknown, neu: unknown): boolean {
  return bausteinFolge(alt) === bausteinFolge(neu);
}

/**
 * Alle Bausteine eines Stands in Lesereihenfolge, auch die in Spalten und
 * Bereichen verschachtelten – dort kann man im Editor ebenso einfügen.
 */
function bausteinFolge(wert: unknown): string {
  const folge: string[] = [];
  const gehe = (w: unknown, schluessel: string) => {
    if (Array.isArray(w)) {
      for (const e of w) gehe(e, schluessel);
      return;
    }
    if (!w || typeof w !== "object") return;
    const b = w as Partial<Baustein>;
    if (typeof b.type === "string" && typeof b.props?.id === "string") folge.push(`${schluessel}:${b.type}#${b.props.id}`);
    for (const [k, v] of Object.entries(w)) gehe(v, k);
  };
  gehe(wert, "");
  return folge.join("|");
}
