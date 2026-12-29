import { anmeldung } from "../_shared/authz.ts";
import { corsHeaders } from "../_shared/http.ts";

/**
 * Titel, Autor und Jahr eines Buches zu einer ISBN – für den Buchscanner.
 * Erst die Deutsche Nationalbibliothek (die meisten Bücher des Vereins sind
 * deutsch), dann Open Library. Über den Server, weil die Kataloge Abrufe
 * direkt aus dem Browser fremder Seiten nicht zusichern (CORS).
 *
 * POST { isbn } → { titel?, autor?, jahr?, quelle } oder 404.
 * Nur für Mitglieder. `verify_jwt` allein genügt dafür nicht: Es lässt auch
 * den öffentlichen Schlüssel der Website durch.
 */

interface Angaben {
  titel?: string;
  autor?: string;
  jahr?: string;
  quelle: string;
}

const antwort = (status: number, daten: unknown) =>
  new Response(JSON.stringify(daten), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const entities = (s: string) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

/** „Mustermann, Karl [Verfasser]“ → „Karl Mustermann“. */
function personName(roh: string): string {
  const ohne = roh.replace(/\[[^\]]*\]/g, "").replace(/\s*\(.*?\)\s*/g, " ").trim().replace(/[,.]$/, "");
  const teile = ohne.split(",").map((t) => t.trim()).filter(Boolean);
  return teile.length === 2 ? `${teile[1]} ${teile[0]}` : ohne;
}

async function dnb(isbn: string): Promise<Angaben | null> {
  const url = `https://services.dnb.de/sru/dnb?version=1.1&operation=searchRetrieve&query=num%3D${isbn}&recordSchema=oai_dc&maximumRecords=1`;
  const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) return null;
  const xml = await r.text();
  const feld = (name: string) => [...xml.matchAll(new RegExp(`<dc:${name}[^>]*>([\\s\\S]*?)</dc:${name}>`, "g"))].map((m) => entities(m[1]).trim());
  const titelRoh = feld("title")[0];
  if (!titelRoh) return null;
  // Im Katalog steht hinter dem Schrägstrich die Verantwortlichkeit: „Titel : Untertitel / Karl Mustermann“.
  const titel = titelRoh.split(" / ")[0].replace(/\s+:\s+/g, ": ").trim();
  const autoren = feld("creator").map(personName).filter(Boolean);
  const jahr = feld("date").map((d) => /\b(1[4-9]\d\d|20\d\d)\b/.exec(d)?.[1]).find(Boolean);
  return { titel, autor: autoren.join(", ") || undefined, jahr, quelle: "Deutsche Nationalbibliothek" };
}

async function openLibrary(isbn: string): Promise<Angaben | null> {
  const r = await fetch(`https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`, {
    signal: AbortSignal.timeout(8000),
    headers: { "User-Agent": "DING-Vereinsprogramm (Buchscanner)" },
  });
  if (!r.ok) return null;
  const daten = (await r.json())[`ISBN:${isbn}`];
  if (!daten?.title) return null;
  return {
    titel: daten.subtitle ? `${daten.title}: ${daten.subtitle}` : daten.title,
    autor: (daten.authors ?? []).map((a: { name: string }) => a.name).join(", ") || undefined,
    jahr: /\b(1[4-9]\d\d|20\d\d)\b/.exec(daten.publish_date ?? "")?.[1],
    quelle: "Open Library",
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return antwort(405, { error: "Nur POST." });
  try {
    const wer = await anmeldung(req);
    if (!wer) return antwort(401, { error: "Nicht angemeldet." });
    const { data: mitglied } = await wer.admin.rpc("is_member", { _user_id: wer.user.id });
    if (mitglied !== true) return antwort(403, { error: "Nur für Mitglieder." });
    const { isbn } = await req.json().catch(() => ({}));
    const nummer = String(isbn ?? "").replace(/[^0-9X]/gi, "").toUpperCase();
    if (nummer.length !== 10 && nummer.length !== 13) return antwort(400, { error: "Keine gültige ISBN." });
    for (const katalog of [dnb, openLibrary]) {
      const treffer = await katalog(nummer).catch(() => null);
      if (treffer) return antwort(200, treffer);
    }
    return antwort(404, { error: "Kein Katalog kennt diese ISBN." });
  } catch (e) {
    return antwort(500, { error: e instanceof Error ? e.message : "Unbekannter Fehler" });
  }
});
