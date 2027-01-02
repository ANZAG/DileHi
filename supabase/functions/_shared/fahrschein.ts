// Eigene Adressen für Dateien in SharePoint.
//
// Der Browser kann sich bei Microsoft nicht ausweisen, und der Zugang der App
// darf ihn nie erreichen. Deshalb bekommt er eine Adresse der Edge Function
// `datei` mit einem Fahrschein: Darin steht, welche Datei er meint und bis wann,
// unterschrieben mit einem Schlüssel, den nur die Funktionen kennen. Ob jemand
// die Datei haben darf, prüft, wer den Fahrschein ausstellt.

/** Eine Datei abholen. */
export interface Lesefahrschein {
  art: "lesen";
  drive: string;
  item: string;
  /** Vorschaubild statt der Datei. */
  vorschau?: true;
  /** Unter diesem Namen zum Speichern anbieten; ohne ihn zum Ansehen. */
  name?: string;
  /** Fassung der Datei: Ändert sie sich, ändert sich die Adresse, und der Browser lädt neu. */
  fassung?: string;
}

/** Eine Datei hochladen. */
export interface Schreibfahrschein {
  art: "schreiben";
  /** Ort und Verhalten bei gleichem Namen, wie `Hochladeziel` in sharepoint.ts. */
  ort: string;
  konflikt: "rename" | "replace";
  /** Adresse der Hochladesitzung; fehlt, wenn die Datei in einem Stück kommen muss. */
  sitzung?: string;
}

/**
 * Die Dateien eines Bandes ablegen, den die Bücherwerkstatt baut. Ein
 * Fahrschein für alle: Ein Buch besteht aus Hunderten kleiner Dateien.
 */
export interface Bandfahrschein {
  art: "band";
  drive: string;
  /** Der Ordner der Bibliothek. */
  ordner: string;
  /** Der Antrag; `datei` prüft bei jeder Datei, ob er noch in Arbeit ist. */
  antrag: string;
}

/** Die neue Website füllen, solange Besucher sie noch nicht sehen (`datei/website.ts`). */
export interface Websitefahrschein {
  art: "website";
  /** In wessen Namen. */
  wer: string;
  /** Ordner der Bilder in der Ablage „gallery“; sein Name ist nicht zu erraten. */
  ordner: string;
}

export type Fahrschein = Lesefahrschein | Schreibfahrschein | Bandfahrschein | Websitefahrschein;

const STUNDE = 60 * 60 * 1000;
/**
 * In diesem Takt laufen Lesefahrscheine ab. Innerhalb eines Takts bekommt
 * dieselbe Datei dieselbe Adresse, sonst lüde der Browser jedes Bild neu.
 */
const TAKT = 3 * STUNDE;

const base64url = (bytes: Uint8Array) => {
  let roh = "";
  for (const b of bytes) roh += String.fromCharCode(b);
  return btoa(roh).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

const ausBase64url = (text: string) =>
  Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (z) => z.charCodeAt(0));

function schluessel(): Promise<CryptoKey> {
  const geheim = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!geheim) throw new Error("SUPABASE_SERVICE_ROLE_KEY fehlt.");
  // Mit Vorsatz: Eine Unterschrift von hier soll nirgends sonst gelten.
  return crypto.subtle.importKey(
    "raw", new TextEncoder().encode(`fahrschein:${geheim}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"],
  );
}

/** Ende der Gültigkeit: Lesen ein bis vier Stunden im festen Takt, Ablegen zwölf Stunden. */
function gueltigBis(art: Fahrschein["art"], jetzt: number): number {
  return art !== "lesen" ? jetzt + 12 * STUNDE : Math.ceil((jetzt + STUNDE) / TAKT) * TAKT;
}

/** Stellt eine Adresse der Edge Function `datei` aus. */
export async function fahrscheinAdresse(schein: Fahrschein, jetzt = Date.now()): Promise<string> {
  const inhalt = base64url(new TextEncoder().encode(JSON.stringify({ ...schein, bis: gueltigBis(schein.art, jetzt) })));
  const unterschrift = await crypto.subtle.sign("HMAC", await schluessel(), new TextEncoder().encode(inhalt));
  return `${Deno.env.get("SUPABASE_URL")}/functions/v1/datei?schein=${inhalt}.${base64url(new Uint8Array(unterschrift))}`;
}

/**
 * Liest einen Fahrschein.
 *
 * @returns Den Fahrschein mit Ablaufzeit oder `null`, wenn er abgelaufen oder nicht von uns ist.
 */
export async function fahrscheinPruefen(text: string | null, jetzt = Date.now()): Promise<(Fahrschein & { bis: number }) | null> {
  const [inhalt, unterschrift] = (text ?? "").split(".");
  if (!inhalt || !unterschrift) return null;
  try {
    const echt = await crypto.subtle.verify(
      "HMAC", await schluessel(), ausBase64url(unterschrift), new TextEncoder().encode(inhalt),
    );
    if (!echt) return null;
    const schein = JSON.parse(new TextDecoder().decode(ausBase64url(inhalt))) as Fahrschein & { bis: number };
    return schein.bis > jetzt ? schein : null;
  } catch {
    return null;
  }
}
