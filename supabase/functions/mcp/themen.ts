// Die Regeln, nach denen Claude eigene Themenseiten in der Wissensbibliothek
// ablegt. Ohne Deno- oder Supabase-Importe, damit die Tests es direkt laden.

/** Ordner für Themen, die die Pflege noch nicht übernommen hat. */
export const THEMEN_ORDNER = "_themen_entwurf";

const GROESSTE_DATEI = 100_000;
const KENNUNG = /^[A-Z0-9]{2,10}(-[a-z0-9]+)+$/;

/** Eine Datei in der Ablage; `fassung` ändert sich mit jedem neuen Inhalt. */
export interface Datei {
  id: string;
  fassung: string;
}

/** Die Dateien der Wissensbibliothek, Wege ab deren Ordner. */
export interface Ablage {
  suchen(weg: string): Promise<Datei | null>;
  /** Die Datei mit dieser Kennung, solange sie im Bibliotheksordner liegt. */
  holen(dateiId: string): Promise<Datei | null>;
  lesen(dateiId: string): Promise<string>;
  /** Legt an und scheitert, wenn es den Weg schon gibt. */
  anlegen(weg: string, inhalt: string): Promise<Datei>;
  ersetzen(dateiId: string, inhalt: string): Promise<Datei>;
}

/** Wer welche Themenseite über Claude angelegt hat. */
export interface Eigentum {
  von(thema: string): Promise<{ created_by: string; item_id: string | null } | null>;
  /** Hält die Kennung für das Mitglied fest; `false`, wenn sie schon vergeben ist. */
  reservieren(thema: string, mitglied: string): Promise<boolean>;
  merken(thema: string, dateiId: string): Promise<void>;
  freigeben(thema: string): Promise<void>;
}

export interface Umgebung {
  mitglied: { id: string; name: string };
  /** „JJJJ-MM-TT“ */
  heute: string;
  yaml: { parse(text: string): unknown; stringify(wert: unknown): string };
  ablage: Ablage;
  eigentum: Eigentum;
  darstellung(kuerzel: string): Promise<{ chapters: { nr: number }[] | null } | null>;
  /** Steht die Themenseite schon in der Bibliothek? */
  vorhanden(thema: string): Promise<boolean>;
}

const kuerzelVon = (thema: string) => thema.split("-")[0];

/** Wo der Entwurf einer Themenseite liegt. */
export const entwurfsweg = (thema: string) => `${THEMEN_ORDNER}/${kuerzelVon(thema)}/${thema}.md`;

/** Prüft die Datei einer Themenseite und setzt Stand und Verfasser. */
async function aufbereiten(thema: string, inhalt: string, u: Umgebung): Promise<string> {
  if (!KENNUNG.test(thema) || thema.length > 90) {
    throw new Error("Die Kennung ist <Kürzel>-<name> in Kleinbuchstaben, Ziffern und Bindestrichen, z. B. NAS15-ausruestung-tornister.");
  }
  if (inhalt.length > GROESSTE_DATEI) throw new Error("Die Datei ist zu lang.");
  const teile = inhalt.replace(/\r\n/g, "\n").match(/^\s*---\n([\s\S]*?)\n---[ \t]*(?:\n|$)([\s\S]*)$/);
  if (!teile) throw new Error("Die Datei beginnt mit Kopfdaten zwischen zwei Zeilen „---“.");
  const kopf = u.yaml.parse(teile[1]) as Record<string, unknown> | null;
  if (!kopf || typeof kopf !== "object" || Array.isArray(kopf)) throw new Error("Die Kopfdaten sind keine Liste von Feldern.");

  const kuerzel = kuerzelVon(thema);
  if (kopf.id !== thema) throw new Error(`In den Kopfdaten muss „id: ${thema}“ stehen.`);
  if (kopf.darstellung !== kuerzel) throw new Error(`In den Kopfdaten muss „darstellung: ${kuerzel}“ stehen.`);
  if (typeof kopf.titel !== "string" || !kopf.titel.trim()) throw new Error("In den Kopfdaten fehlt der titel.");
  const darstellung = await u.darstellung(kuerzel);
  if (!darstellung) throw new Error(`Die Darstellung „${kuerzel}“ gibt es nicht.`);
  const kapitel = Number(kopf.kapitel);
  const erlaubt = darstellung.chapters?.length ? darstellung.chapters.map((k) => Number(k.nr)) : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  if (!erlaubt.includes(kapitel)) throw new Error(`kapitel muss eines von ${erlaubt.join(", ")} sein.`);

  const neu = u.yaml.stringify({ ...kopf, stand: u.heute, angelegt_von: u.mitglied.name }).trimEnd();
  return `---\n${neu}\n---\n\n${teile[2].trim()}\n`;
}

/**
 * Legt eine eigene Themenseite an oder schreibt sie neu. Themen, die jemand
 * anderes angelegt hat oder die ohne Claude entstanden sind, bleiben unberührt.
 *
 * @param fassung Beim Überschreiben die Fassung, die zuletzt gelesen wurde –
 *   sonst gingen Änderungen der Pflege verloren.
 */
export async function themaSpeichern(
  thema: string, inhalt: string, fassung: string | null, u: Umgebung,
): Promise<Datei> {
  const datei = await aufbereiten(thema, inhalt, u);
  const eintrag = await u.eigentum.von(thema);
  if (eintrag && eintrag.created_by !== u.mitglied.id) {
    throw new Error("Dieses Thema hat ein anderes Mitglied angelegt. Ändern kann es nur, wer es angelegt hat.");
  }

  if (eintrag?.item_id) {
    const da = await u.ablage.holen(eintrag.item_id);
    if (!da) throw new Error("Die Datei dieses Themas liegt nicht mehr in der Bibliothek. Frag die Pflege der Wissensbibliothek.");
    if (da.fassung !== fassung) {
      throw new Error("Lies das Thema zuerst mit „bibliothek_thema_lesen“ und gib dessen „fassung“ mit: Die Datei kann inzwischen geändert sein.");
    }
    return u.ablage.ersetzen(da.id, datei);
  }

  const vergeben = "Unter dieser Kennung gibt es schon eine Themenseite, die du nicht über Claude angelegt hast. Nimm einen anderen Namen.";
  const wege = [`themen/${kuerzelVon(thema)}/${thema}.md`, entwurfsweg(thema)];
  if (await u.vorhanden(thema)) throw new Error(vergeben);
  for (const weg of wege) if (await u.ablage.suchen(weg)) throw new Error(vergeben);
  if (!eintrag && !(await u.eigentum.reservieren(thema, u.mitglied.id))) throw new Error(vergeben);

  let neu: Datei;
  try {
    neu = await u.ablage.anlegen(entwurfsweg(thema), datei);
  } catch (e) {
    await u.eigentum.freigeben(thema);
    throw e;
  }
  await u.eigentum.merken(thema, neu.id);
  return neu;
}
