// SharePoint über Microsoft Graph – die Ablage für grosse Dateien.
//
// Eigene App-Registrierung, getrennt von der für den Mailversand, damit ein
// durchgesickertes Geheimnis nicht beides öffnet. Das Recht `Sites.Selected`
// zeigt der App nur die eine freigegebene Website (docs/sharepoint.md).
//
// Alles liegt unter FOLDER. Bei jeder Datei wird geprüft, dass sie dort liegt:
// Die Kennung kommt vom Browser, sonst liesse sich jede Datei der Website
// herunterladen oder löschen.

import { fahrscheinAdresse } from "./fahrschein.ts";

export const FOLDER = "Quellensammlung";

/**
 * Der Eingangskorb: Hier abgelegte Dateien erscheinen in DING zum Zuordnen und
 * wandern dabei in die Quellensammlung – für viele oder sehr grosse Dateien.
 */
export const INBOX = "Posteingang";

/**
 * Hier legt der Sicherungslauf die verschlüsselten Datenbank-Sicherungen ab.
 * Nicht im Eingangskorb: Eine Sicherung ist keine Quelle.
 */
export const SICHERUNGEN = "Sicherungen";

/**
 * Angefangene Bücher des Scanners, je Buch ein Ordner `Scanner/<Kennung>`
 * (Tabelle `scan_projects`). Nicht im Eingangskorb: Das sind Fotos eines
 * Buches, das noch fertig gescannt wird.
 */
export const SCANNER = "Scanner";

/**
 * Kleinere Fassungen grosser Bücher fürs Handy (Tabelle `source_reading_copies`).
 * Unter FOLDER, damit für sie dieselben Prüfungen gelten und der Eingangskorb
 * sie nicht als unzugeordnete Dateien zeigt.
 */
export const LESEFASSUNGEN = "Lesefassungen";

/** Grosse Bücher in kleinen Teilen, je Buch ein Ordner. Unter FOLDER aus demselben Grund. */
export const TEILE = "In Teilen";

/** Stückgrösse beim Hochladen. Graph verlangt ein Vielfaches von 320 KiB. */
export const CHUNK = 320 * 1024 * 32; // 10 MiB

const GRAPH = "https://graph.microsoft.com/v1.0";

/**
 * Ab April 2027 gibt Microsoft keine Adressen mehr heraus, die ohne Anmeldung
 * gelten: weder zum Herunterladen noch für Vorschau oder Hochladen. Zwei Tage
 * früher, damit keine Zeitzone eine Lücke lässt.
 */
const ENDE_OFFENER_ADRESSEN = Date.parse("2027-03-30T00:00:00Z");

/**
 * Laufen die Dateien über unsere Funktion `datei` statt direkt zwischen Browser
 * und Microsoft? Bis zum Ende der offenen Adressen nicht: Der direkte Weg ist
 * schneller und kostet bei Supabase kein Datenvolumen. `SHAREPOINT_DURCHREICHEN=ja`
 * schaltet vorher um, zum Ausprobieren.
 */
export function wirdDurchgereicht(): boolean {
  return Deno.env.get("SHAREPOINT_DURCHREICHEN") === "ja" || Date.now() >= ENDE_OFFENER_ADRESSEN;
}

export interface SharePointTarget {
  siteId: string;
  siteName: string;
  driveId: string;
  driveName: string;
}

export interface DriveItem {
  id: string;
  name: string;
  /** Ändert sich mit jeder Fassung der Datei. */
  eTag?: string;
  size?: number;
  file?: { mimeType?: string };
  folder?: { childCount?: number };
  parentReference?: { path?: string; id?: string };
  "@microsoft.graph.downloadUrl"?: string;
}

/** Was eine Quelle (Tabelle `sources`) über ihre Datei festhält. */
export function dateiSpalten(item: DriveItem) {
  return { drive_item_id: item.id, file_name: item.name, file_size: item.size ?? null, mime_type: item.file?.mimeType ?? null };
}

/** Eine Datei im Eingangskorb, mit ihrem Weg ab der Bibliothek. */
export interface UnsortedFile {
  id: string;
  name: string;
  path: string;
  size: number;
  mimeType: string | null;
}

/**
 * Der Mandant ist für Mailversand und Ablage derselbe, deshalb reicht
 * `MS_TENANT_ID`. Anwendungs-ID und Geheimnis bleiben getrennt.
 */
function tenantId(): string {
  return Deno.env.get("SHAREPOINT_TENANT_ID") || Deno.env.get("MS_TENANT_ID") || "";
}

/** Nennt die fehlenden Geheimnisse für eine verständliche Meldung. */
export function missingSecrets(): string[] {
  const fehlt = ["SHAREPOINT_CLIENT_ID", "SHAREPOINT_CLIENT_SECRET"].filter((n) => !Deno.env.get(n));
  // Gemeldet wird der gemeinsame Name, so steht er in beiden Anleitungen.
  if (!tenantId()) fehlt.unshift("MS_TENANT_ID");
  return fehlt;
}

const schluessel = new Map<string, { value: string; until: number }>();
const unterwegs = new Map<string, Promise<string>>();

/** Wie `zugangHolen`; wer zugleich fragt, wartet auf dieselbe Antwort. */
function zugangFuer(dienst: string, ausweis: () => Promise<Record<string, string>>): Promise<string> {
  let anfrage = unterwegs.get(dienst);
  if (!anfrage) {
    anfrage = zugangHolen(dienst, ausweis).finally(() => unterwegs.delete(dienst));
    unterwegs.set(dienst, anfrage);
  }
  return anfrage;
}

/**
 * Holt einen Zugangsschlüssel für einen Dienst von Microsoft.
 *
 * @param dienst  `https://graph.microsoft.com` oder die Adresse der SharePoint-Umgebung.
 * @param ausweis Womit sich die App ausweist: Passwort oder Zertifikat.
 */
async function zugangHolen(dienst: string, ausweis: () => Promise<Record<string, string>>): Promise<string> {
  const gemerkt = schluessel.get(dienst);
  if (gemerkt && Date.now() < gemerkt.until) return gemerkt.value;
  const fehlt = missingSecrets();
  if (fehlt.length > 0) {
    throw new Error(`SharePoint ist nicht eingerichtet. Es fehlt: ${fehlt.join(", ")}.`);
  }
  const resp = await fetch(anmeldeAdresse(), {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: Deno.env.get("SHAREPOINT_CLIENT_ID")!,
      ...await ausweis(),
      scope: `${dienst}/.default`,
      grant_type: "client_credentials",
    }),
  });
  if (!resp.ok) {
    throw new Error(`Anmeldung bei Microsoft fehlgeschlagen: ${await graphReason(resp)}`);
  }
  const data = await resp.json();
  // Microsoft stellt den Schlüssel auch ohne Rechte aus; der Dienst meldet dann
  // nur, die Anmeldung sei fehlgeschlagen. Vor dem Merken: Sonst gälte ein Schlüssel ohne Rechte noch eine Stunde
  // weiter, nachdem die Zustimmung erteilt ist.
  if (rechteAus(data.access_token)?.length === 0) {
    const wo = dienst.includes("graph.microsoft.com") ? "Microsoft Graph" : "SharePoint";
    throw new Error(`Der App fehlt bei „${wo}“ die Anwendungsberechtigung „Sites.Selected“ mit Administratorzustimmung.`);
  }
  // Eine Minute Luft, damit kein Aufruf mit einem gerade ablaufenden Schlüssel startet.
  schluessel.set(dienst, { value: data.access_token, until: Date.now() + (Number(data.expires_in) - 60) * 1000 });
  return data.access_token;
}

/** Die Anwendungsrechte in einem Zugangsschlüssel; `null`, wenn er nicht lesbar ist. */
function rechteAus(zugang: string): string[] | null {
  try {
    const { roles } = JSON.parse(atob(zugang.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return Array.isArray(roles) ? roles : [];
  } catch {
    return null;
  }
}

const anmeldeAdresse = () => `https://login.microsoftonline.com/${tenantId()}/oauth2/v2.0/token`;

const accessToken = () =>
  zugangFuer("https://graph.microsoft.com", () => Promise.resolve({ client_secret: Deno.env.get("SHAREPOINT_CLIENT_SECRET")! }));

/**
 * Meldet die App schon einmal bei Graph an, während noch anderes läuft. Ein
 * Fehler zeigt sich erst bei der Anfrage, die den Zugang braucht.
 */
export const graphVorbereiten = (): void => void accessToken().catch(() => undefined);

/** Welche Anwendungsrechte die App bei Microsoft Graph hat, etwa „Sites.Selected“. */
export const graphRechte = async () => rechteAus(await accessToken()) ?? [];

/** Ist das Zertifikat hinterlegt, ohne das SharePoint selbst die App nicht einlässt? */
export const hatZertifikat = () => Boolean(Deno.env.get("SHAREPOINT_ZERTIFIKAT"));

/**
 * Ein Zugangsschlüssel für SharePoint selbst statt für Graph. Nötig für die
 * Stücke einer Hochladesitzung: Deren Adresse liegt bei SharePoint, und das
 * lässt eine App nur mit Zertifikat ein, nicht mit Passwort.
 */
async function sharepointZugang(adresse: string): Promise<string> {
  const zertifikat = Deno.env.get("SHAREPOINT_ZERTIFIKAT");
  if (!zertifikat) throw new Error("Für grosse Dateien fehlt das Zertifikat SHAREPOINT_ZERTIFIKAT (docs/sharepoint.md, Abschnitt 9).");
  return await zugangFuer(`https://${new URL(adresse).hostname}`, async () => ({
    client_assertion_type: "urn:ietf:params:oauth:client-assertion-type:jwt-bearer",
    client_assertion: await unterschriebenerAusweis(zertifikat),
  }));
}

/**
 * Der Ausweis der App, mit dem Zertifikat unterschrieben.
 *
 * @param zertifikat Fingerabdruck (SHA-256, base64url) und privater Schlüssel
 *                   (PKCS #8, base64), durch einen Punkt getrennt.
 */
async function unterschriebenerAusweis(zertifikat: string): Promise<string> {
  const [fingerabdruck, privat] = zertifikat.trim().split(".");
  const url = (text: string) => btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const key = await crypto.subtle.importKey(
    "pkcs8", Uint8Array.from(atob(privat ?? ""), (z) => z.charCodeAt(0)), { name: "RSA-PSS", hash: "SHA-256" }, false, ["sign"],
  );
  const jetzt = Math.floor(Date.now() / 1000);
  const app = Deno.env.get("SHAREPOINT_CLIENT_ID")!;
  const text = [
    { alg: "PS256", typ: "JWT", "x5t#S256": fingerabdruck },
    { aud: anmeldeAdresse(), iss: app, sub: app, jti: crypto.randomUUID(), nbf: jetzt - 60, exp: jetzt + 300 },
  ].map((teil) => url(JSON.stringify(teil))).join(".");
  const unterschrift = await crypto.subtle.sign({ name: "RSA-PSS", saltLength: 32 }, key, new TextEncoder().encode(text));
  return `${text}.${url(String.fromCharCode(...new Uint8Array(unterschrift)))}`;
}

/** Die Meldung aus einer Antwort von Graph, ohne den ganzen Rumpf. */
export async function graphReason(resp: Response): Promise<string> {
  try {
    const body = await resp.json();
    return body?.error?.message ?? body?.error_description ?? `HTTP ${resp.status}`;
  } catch {
    return `HTTP ${resp.status}`;
  }
}

export async function graph(path: string, init: RequestInit = {}): Promise<Response> {
  const resp = await fetch(path.startsWith("http") ? path : `${GRAPH}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${await accessToken()}`,
      ...(init.body && typeof init.body === "string" ? { "Content-Type": "application/json" } : {}),
      ...init.headers,
    },
  });
  return resp;
}

export async function graphJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const resp = await graph(path, init);
  if (!resp.ok) throw new Error(`SharePoint: ${await graphReason(resp)}`);
  return await resp.json() as T;
}

const targets = new Map<string, { target: SharePointTarget; until: number }>();

/**
 * Ermittelt Website und Dokumentbibliothek zu einer Adresse wie
 * https://verein.sharepoint.com/sites/Vereinsablage.
 */
export async function resolveTarget(siteUrl: string): Promise<SharePointTarget> {
  const cached = targets.get(siteUrl);
  if (cached && Date.now() < cached.until) return cached.target;

  let url: URL;
  try {
    url = new URL(siteUrl);
  } catch {
    throw new Error("Die Adresse der SharePoint-Website ist keine gültige Adresse.");
  }
  if (!url.hostname.endsWith(".sharepoint.com")) {
    throw new Error("Die Adresse muss auf .sharepoint.com enden, etwa https://verein.sharepoint.com/sites/Ablage.");
  }
  const path = url.pathname.replace(/\/+$/, "");
  const site = await graphJson<{ id: string; displayName: string }>(
    `/sites/${url.hostname}:${path || "/"}`
  );
  const drive = await graphJson<{ id: string; name: string }>(`/sites/${site.id}/drive`);
  const target = { siteId: site.id, siteName: site.displayName, driveId: drive.id, driveName: drive.name };
  targets.set(siteUrl, { target, until: Date.now() + 10 * 60 * 1000 });
  return target;
}

/**
 * Liefert einen Ordner der Bibliothek und legt ihn an, falls es ihn nicht gibt.
 *
 * Nie „replace": Das ersetzte einen gleichnamigen Ordner samt Inhalt. Legen
 * zwei Aufrufe ihn gleichzeitig an, holt sich der zweite den vorhandenen.
 *
 * @param unter Weg zum Elternordner, leer für die oberste Ebene.
 */
export async function ensureFolder(
  target: SharePointTarget,
  name = FOLDER,
  unter = ""
): Promise<DriveItem> {
  const weg = (unter ? [...unter.split("/"), name] : [name]).map(encodeURIComponent).join("/");
  const holen = () => graph(`/drives/${target.driveId}/root:/${weg}`);

  const da = await holen();
  if (da.ok) return await da.json() as DriveItem;
  if (da.status !== 404) throw new Error(`SharePoint: ${await graphReason(da)}`);

  const eltern = unter
    ? `/drives/${target.driveId}/root:/${unter.split("/").map(encodeURIComponent).join("/")}:/children`
    : `/drives/${target.driveId}/root/children`;
  const angelegt = await graph(eltern, {
    method: "POST",
    body: JSON.stringify({ name, folder: {}, "@microsoft.graph.conflictBehavior": "fail" }),
  });
  if (angelegt.ok) return await angelegt.json() as DriveItem;
  if (angelegt.status === 409) {
    const nochmal = await holen();
    if (nochmal.ok) return await nochmal.json() as DriveItem;
  }
  throw new Error(`SharePoint: ${await graphReason(angelegt)}`);
}

/**
 * Legt einen neuen Ordner an. Gibt es den Namen schon (zwei Quellen mit
 * gleichem Titel), hängt SharePoint eine Nummer an.
 *
 * @param eltern Der Ordner, in den er kommt.
 */
export async function neuerOrdner(target: SharePointTarget, eltern: DriveItem, name: string): Promise<DriveItem> {
  return await graphJson<DriveItem>(`/drives/${target.driveId}/items/${encodeURIComponent(eltern.id)}/children`, {
    method: "POST",
    body: JSON.stringify({ name, folder: {}, "@microsoft.graph.conflictBehavior": "rename" }),
  });
}

/**
 * Listet den Eingangskorb: alles in der Bibliothek ausser der Quellensammlung.
 *
 * Absichtlich nicht nur `Posteingang`, damit auch Dateien in anders benannten
 * Ordnern auftauchen. Höchstens vier Ebenen und `max` Dateien, damit eine
 * grosse Bibliothek die Funktion nicht sprengt.
 *
 * @param ausgenommen Ordner (Weg ab der Bibliothek) mit anderem Zweck, etwa
 *                    die Wissensbibliothek auf derselben Website.
 */
export async function listUnsorted(
  target: SharePointTarget,
  max = 300,
  ausgenommen: string[] = []
): Promise<UnsortedFile[]> {
  const gesperrt = new Set(ausgenommen.map(ordnerSchluessel));
  const gefunden: UnsortedFile[] = [];

  const besuche = async (relativ: string, tiefe: number): Promise<void> => {
    if (gefunden.length >= max || tiefe > 4) return;
    const adresse = relativ === ""
      ? `/drives/${target.driveId}/root/children`
      : `/drives/${target.driveId}/root:/${relativ.split("/").map(encodeURIComponent).join("/")}:/children`;
    const { value } = await graphJson<{ value: DriveItem[] }>(
      `${adresse}?$select=id,name,size,file,folder&$top=200`
    );
    for (const eintrag of value) {
      if (gefunden.length >= max) return;
      const weg = relativ === "" ? eintrag.name : `${relativ}/${eintrag.name}`;
      if (eintrag.folder) {
        if (relativ === "" && eintrag.name === FOLDER) continue; // die Ablage selbst
        if (gesperrt.has(ordnerSchluessel(weg))) continue;
        await besuche(weg, tiefe + 1);
      } else if (eintrag.file) {
        gefunden.push({
          id: eintrag.id,
          name: eintrag.name,
          path: weg,
          size: eintrag.size ?? 0,
          mimeType: eintrag.file.mimeType ?? null,
        });
      }
    }
  };

  await besuche("", 0);
  return gefunden;
}

/**
 * Schiebt eine Datei aus dem Eingangskorb in die Quellensammlung. Erst dort
 * gilt sie als zugeordnet und unterliegt denselben Prüfungen wie jede andere.
 */
export async function moveIntoCollection(
  target: SharePointTarget,
  itemId: string,
  epoch: string,
  ausgenommen: string[] = []
): Promise<DriveItem> {
  const item = await graphJson<DriveItem>(
    `/drives/${target.driveId}/items/${encodeURIComponent(itemId)}` +
      "?$select=id,name,size,file,parentReference"
  );
  if (!item.file) throw new Error("Das ist keine Datei, sondern ein Ordner.");
  // Was der Eingangskorb nicht zeigt, lässt sich auch nicht über eine
  // erfundene Kennung zuordnen.
  const gesperrt = ausgenommen.find((f) => isInFolder(item.parentReference?.path?.toLowerCase(), f.toLowerCase()));
  if (gesperrt) throw new Error(`Diese Datei gehört zum Ordner „${gesperrt}“ und nicht in die Quellensammlung.`);
  if (isInFolder(item.parentReference?.path)) return item; // liegt schon richtig

  await ensureFolder(target);
  const ziel = await ensureFolder(target, safeSegment(epoch), FOLDER);
  return await graphJson<DriveItem>(`/drives/${target.driveId}/items/${encodeURIComponent(itemId)}`, {
    method: "PATCH",
    body: JSON.stringify({
      parentReference: { id: ziel.id },
      name: safeFileName(item.name),
      "@microsoft.graph.conflictBehavior": "rename",
    }),
  });
}

/** SharePoint unterscheidet bei Ordnernamen nicht nach Gross- und Kleinschreibung. */
function ordnerSchluessel(weg: string): string {
  return weg.replace(/^\/+|\/+$/g, "").toLowerCase();
}

/**
 * Prüft, ob die Wissensbibliothek auf derselben Website liegt – auch dann,
 * wenn für sie keine eigene eingetragen ist. Dann ist ihr Ordner für den
 * Eingangskorb tabu.
 */
export function sameSite(a: string | null | undefined, b: string): boolean {
  const norm = (u: string) => u.trim().replace(/\/+$/, "").toLowerCase();
  return !a || norm(a) === norm(b);
}

/** Ersetzt Zeichen, die SharePoint in Dateinamen nicht annimmt. Umlaute bleiben. */
export function safeFileName(name: string): string {
  const cleaned = name.replace(/["*:<>?/\\|#%]/g, "_").replace(/^[\s.]+|[\s.]+$/g, "").slice(0, 180);
  return cleaned || "Datei";
}

/** Ein Ordnername aus einer Epoche: nur Buchstaben, Ziffern, Bindestrich, Unterstrich. */
export function safeSegment(value: string): string {
  return value.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 60) || "allgemein";
}

/** Wohin eine Datei hochgeladen wird. */
export interface Hochladeziel {
  /** Weg für Graph, an den sich `/content` und `/createUploadSession` anhängen lassen. */
  ort: string;
  /** Bei gleichem Namen umbenennen oder ersetzen. */
  konflikt: "rename" | "replace";
}

/** Eine neue Datei der Quellensammlung – oder im Posteingang, für Scans ohne Quelle. */
export function quellenZiel(target: SharePointTarget, subfolder: string, fileName: string, inbox = false): Hochladeziel {
  const teile = inbox
    ? [INBOX, `${Date.now()}_${safeFileName(fileName)}`]
    : [FOLDER, safeSegment(subfolder), `${Date.now()}_${safeFileName(fileName)}`];
  return { ort: `/drives/${target.driveId}/root:/${teile.map(encodeURIComponent).join("/")}:`, konflikt: "rename" };
}

/** Eine vorhandene Datei; SharePoint legt eine neue Fassung an. */
export const dateiZiel = (target: SharePointTarget, itemId: string): Hochladeziel =>
  ({ ort: `/drives/${target.driveId}/items/${encodeURIComponent(itemId)}`, konflikt: "replace" });

/** Eine Datei dieses Namens in einem Ordner. */
export const ordnerZiel = (target: SharePointTarget, ordnerId: string, name: string, konflikt: Hochladeziel["konflikt"]): Hochladeziel =>
  ({ ort: `/drives/${target.driveId}/items/${encodeURIComponent(ordnerId)}:/${encodeURIComponent(name)}:`, konflikt });

/** Öffnet eine Hochladesitzung; ihre Adresse nimmt die Datei in Stücken. */
async function hochladeSitzung({ ort, konflikt }: Hochladeziel): Promise<string> {
  const { uploadUrl } = await graphJson<{ uploadUrl: string }>(`${ort}/createUploadSession`, {
    method: "POST", body: JSON.stringify({ item: { "@microsoft.graph.conflictBehavior": konflikt } }),
  });
  return uploadUrl;
}

/** Eingebaute Anmeldung und mitgeschickter Schlüssel vertragen sich nicht. */
export function ohneTempauth(adresse: string): string {
  return adresse.replace(/([?&])tempauth=[^&]*&?/, "$1").replace(/[?&]$/, "");
}

/**
 * Die Adresse, an die der Browser eine Datei in Stücken von `CHUNK` schickt:
 * direkt bei Microsoft oder, wenn durchgereicht wird, bei der Funktion `datei`.
 *
 * @param groesse Grösse der Datei, soweit bekannt. Passt sie in ein Stück,
 *                braucht es keine Sitzung und kein Zertifikat.
 */
export async function hochladeAdresse(ziel: Hochladeziel, groesse = Infinity): Promise<string> {
  if (!wirdDurchgereicht()) return await hochladeSitzung(ziel);
  if (groesse <= CHUNK) return await fahrscheinAdresse({ art: "schreiben", ...ziel });
  if (!hatZertifikat()) {
    throw new Error(`Dateien über 10 MB nimmt SharePoint so gerade nicht an. Leg die Datei in den Ordner „${INBOX}“ in SharePoint, dann lässt sie sich im Eingangskorb zuordnen.`);
  }
  return await fahrscheinAdresse({ art: "schreiben", ...ziel, sitzung: ohneTempauth(await hochladeSitzung(ziel)) });
}

/** Was eine GitHub-Action zum Abholen oder Hochladen braucht. */
export interface Direktzugang {
  /** Kopf `Authorization` für die Adresse; fehlt, solange sie ohne Anmeldung gilt. */
  anmeldung?: string;
}

/**
 * Die Hochladeadresse für die GitHub-Actions. Sie laden immer direkt zu
 * Microsoft: Bücher und Sicherungen sind zu gross für unsere Funktion. Der
 * Zugangsschlüssel gilt eine Stunde und geht nur an sie, nie an den Browser.
 */
export async function hochladeAuftrag(ziel: Hochladeziel): Promise<Direktzugang & { uploadUrl: string }> {
  const uploadUrl = await hochladeSitzung(ziel);
  if (!wirdDurchgereicht()) return { uploadUrl };
  return { uploadUrl: ohneTempauth(uploadUrl), anmeldung: `Bearer ${await sharepointZugang(uploadUrl)}` };
}

/** Die Abholadresse für die GitHub-Actions, aus demselben Grund direkt bei Microsoft. */
export async function abholAuftrag(target: SharePointTarget, item: DriveItem): Promise<Direktzugang & { url: string }> {
  if (wirdDurchgereicht()) {
    return { url: `${GRAPH}${inhaltsweg(target.driveId, item.id)}`, anmeldung: `Bearer ${await accessToken()}` };
  }
  const url = item["@microsoft.graph.downloadUrl"];
  if (!url) throw new Error("SharePoint hat keine Download-Adresse geliefert.");
  return { url };
}

/** Der Weg zum Inhalt einer Datei bei Graph. */
export const inhaltsweg = (driveId: string, itemId: string) => `/drives/${driveId}/items/${encodeURIComponent(itemId)}/content`;

/**
 * Die Adresse, unter der der Browser eine Datei abholt: direkt bei Microsoft
 * oder, wenn durchgereicht wird, bei der Funktion `datei`. Gilt ohne Anmeldung
 * und nur kurz; wer sie herausgibt, prüft vorher die Rechte.
 *
 * @param speichern Zum Speichern statt zum Ansehen.
 */
export async function abholAdresse(target: Pick<SharePointTarget, "driveId">, item: DriveItem, speichern = false): Promise<string | null> {
  if (!wirdDurchgereicht()) return item["@microsoft.graph.downloadUrl"] ?? null;
  return await fahrscheinAdresse({
    art: "lesen", drive: target.driveId, item: item.id, ...(speichern && { name: item.name }), ...(item.eTag && { fassung: item.eTag }),
  });
}

/** Die Adresse des Vorschaubilds (800 px) bei der Funktion `datei`. */
export const vorschauAdresse = (target: Pick<SharePointTarget, "driveId">, item: DriveItem): Promise<string> =>
  fahrscheinAdresse({ art: "lesen", drive: target.driveId, item: item.id, vorschau: true, ...(item.eTag && { fassung: item.eTag }) });

/**
 * Liest eine Datei samt Microsofts Download-Adresse, aber nur, wenn sie unter
 * FOLDER liegt.
 *
 * Ohne `$select`: Die Download-Adresse ist eine Anmerkung an der Antwort
 * (`@microsoft.graph.downloadUrl`), die Graph bei einer Auswahlliste
 * stillschweigend weglässt.
 */
export async function fileInFolder(target: SharePointTarget, itemId: string): Promise<DriveItem> {
  const item = await graphJson<DriveItem>(
    `/drives/${target.driveId}/items/${encodeURIComponent(itemId)}`
  );
  if (!isInFolder(item.parentReference?.path)) {
    throw new Error("Diese Datei gehört nicht zur Ablage der Quellensammlung.");
  }
  return item;
}

/**
 * Liefert eine Vorschau zum Einbetten, wie SharePoint sie selbst zeigt.
 *
 * Die Download-Adresse taugt dafür nicht: Sie liefert die Datei zum Speichern,
 * und ein grosser Scan müsste erst ganz geladen werden. Die Vorschau blättert
 * seitenweise und gilt ohne Anmeldung für kurze Zeit.
 */
export async function previewUrl(target: SharePointTarget, itemId: string): Promise<string> {
  await fileInFolder(target, itemId);
  const antwort = await graphJson<{ getUrl?: string }>(
    `/drives/${target.driveId}/items/${encodeURIComponent(itemId)}/preview`,
    { method: "POST", body: JSON.stringify({}) }
  );
  if (!antwort.getUrl) throw new Error("SharePoint hat für diese Datei keine Vorschau geliefert.");
  return antwort.getUrl;
}

/**
 * Prüft, ob ein Eltern-Pfad wie `/drives/…/root:/Quellensammlung/mittelalter`
 * genau in oder unter dem Ordner der obersten Ebene liegt – nicht in
 * „QuellensammlungPrivat" und nicht in einem gleichnamigen Ordner tiefer.
 */
export function isInFolder(parentPath: string | undefined, folder: string = FOLDER): boolean {
  let path = parentPath ?? "";
  try {
    path = decodeURIComponent(path);
  } catch {
    return false;
  }
  const marker = path.indexOf("/root:");
  if (marker < 0) return false;
  const below = path.slice(marker + "/root:".length);
  return below === `/${folder}` || below.startsWith(`/${folder}/`);
}

/** Löscht in den Papierkorb der Website; dort lässt sich die Datei 93 Tage wiederherstellen. */
export async function deleteFile(target: SharePointTarget, itemId: string): Promise<void> {
  await fileInFolder(target, itemId);
  const resp = await graph(`/drives/${target.driveId}/items/${encodeURIComponent(itemId)}`, { method: "DELETE" });
  if (!resp.ok && resp.status !== 404) throw new Error(`SharePoint: ${await graphReason(resp)}`);
}

/**
 * Löscht die Lesefassung einer Quelle oder den Ordner mit ihren Teilen. Beides
 * lässt sich jederzeit neu bauen; fehlt es schon, soll daran nichts scheitern.
 */
export async function lesefassungLoeschen(target: SharePointTarget, itemId: string): Promise<void> {
  await deleteFile(target, itemId).catch((err) => console.warn("Lesefassung nicht gelöscht:", err));
}

/** Lädt eine Datei in einem Stück hoch; Graph nimmt so bis 250 MB an. */
export async function hochladenAmStueck({ ort, konflikt }: Hochladeziel, bytes: Uint8Array): Promise<Response> {
  return await graph(`${ort}/content?@microsoft.graph.conflictBehavior=${konflikt}`, {
    method: "PUT",
    headers: { "Content-Type": "application/octet-stream" },
    // TypeScript trennt Uint8Array nach Art des Puffers; fetch nimmt diesen.
    body: bytes as BodyInit,
  });
}

/**
 * Reicht ein Stück an eine Hochladesitzung weiter.
 *
 * @param bereich Der Kopf `Content-Range` des Stücks.
 */
export async function stueckHochladen(sitzung: string, bereich: string, bytes: Uint8Array): Promise<Response> {
  return await fetch(sitzung, {
    method: "PUT",
    headers: { Authorization: `Bearer ${await sharepointZugang(sitzung)}`, "Content-Range": bereich },
    body: bytes as BodyInit,
  });
}

/** Weg eines angefangenen Buches (oder einer Datei darin), für Graph verschlüsselt. */
function scanWeg(projekt: string, name?: string): string {
  return [SCANNER, projekt, ...(name ? [name] : [])].map(encodeURIComponent).join("/");
}

/**
 * Eine Datei eines angefangenen Buches. Eine gleichen Namens wird ersetzt: Der
 * Stand der Sitzung wird immer wieder geschrieben, und ein abgebrochenes
 * Hochladen darf neu beginnen.
 */
export const scanZiel = (target: SharePointTarget, projekt: string, name: string): Hochladeziel =>
  ({ ort: `/drives/${target.driveId}/root:/${scanWeg(projekt, name)}:`, konflikt: "replace" });

/**
 * Die Dateien eines angefangenen Buches – alle oder nur die genannten. Ohne
 * `$select`, sonst fehlt die Download-Adresse.
 */
export async function scanDateien(target: SharePointTarget, projekt: string, namen?: string[]): Promise<DriveItem[]> {
  if (namen) {
    const gefunden: DriveItem[] = [];
    for (const name of namen) {
      const r = await graph(`/drives/${target.driveId}/root:/${scanWeg(projekt, name)}`);
      if (r.status === 404) continue;
      if (!r.ok) throw new Error(`SharePoint: ${await graphReason(r)}`);
      const d = await r.json() as DriveItem;
      if (d.file) gefunden.push(d);
    }
    return gefunden;
  }
  const alle: DriveItem[] = [];
  let adresse: string | null = `/drives/${target.driveId}/root:/${scanWeg(projekt)}:/children?$top=999`;
  // Ein dickes Buch hat einige tausend Dateien; mehr als zehn Seiten zu je
  // 999 Einträgen sind es nie.
  for (let runde = 0; adresse && runde < 10; runde++) {
    const r = await graph(adresse);
    if (r.status === 404) return alle;
    if (!r.ok) throw new Error(`SharePoint: ${await graphReason(r)}`);
    const seite = await r.json() as { value: DriveItem[]; "@odata.nextLink"?: string };
    alle.push(...seite.value.filter((i) => i.file));
    adresse = seite["@odata.nextLink"] ?? null;
  }
  return alle;
}

/** Den Ordner eines angefangenen Buches löschen (in den Papierkorb der Website). */
export async function scanOrdnerLoeschen(target: SharePointTarget, projekt: string): Promise<void> {
  const r = await graph(`/drives/${target.driveId}/root:/${scanWeg(projekt)}`, { method: "DELETE" });
  if (!r.ok && r.status !== 404) throw new Error(`SharePoint: ${await graphReason(r)}`);
}
