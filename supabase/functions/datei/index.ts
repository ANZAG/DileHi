import { beharrlich } from "../_shared/abruf.ts";
import { gehoertDazu, zielVon } from "../_shared/bandablage.ts";
import { type Bandfahrschein, fahrscheinPruefen, type Lesefahrschein, type Schreibfahrschein } from "../_shared/fahrschein.ts";
import { Abweisung, bediene, corsHeadersMit, json } from "../_shared/http.ts";
import { graph, graphReason, hochladenAmStueck, inhaltsweg, stueckHochladen, type DriveItem } from "../_shared/sharepoint.ts";

/**
 * Reicht Dateien zwischen Browser und SharePoint durch.
 *
 * Zugelassen ist nur, wer einen gültigen Fahrschein mitbringt
 * (`_shared/fahrschein.ts`); ausgestellt wird er nach der Prüfung der Rechte in
 * `library-files`, `sharepoint-files` und `mcp`. Ohne Anmeldung erreichbar, weil ein
 * `<img>` und ein Download keinen Schlüssel mitschicken können.
 *
 * GET, HEAD  Die Datei oder ihr Vorschaubild, mit `Range` auch ein Ausschnitt.
 *            Supabase beendet eine Antwort nach 150 Sekunden: Grosse Dateien
 *            holt der Browser deshalb in Stücken.
 * PUT        Ein Stück einer Datei, mit `Content-Range` wie bei Microsoft. Für
 *            einen Band der Bücherwerkstatt die ganze Datei, ihr Weg im Ordner
 *            der Bibliothek steht in `pfad`.
 *
 * Mit einem Fahrschein für die neue Website gilt, was in `website.ts` steht.
 */

/** Grenze je Stück, wie bei Microsoft; die Funktion hält es im Arbeitsspeicher. */
const MAX_STUECK = 60 * 1024 * 1024;

const KOPF = {
  ...corsHeadersMit("range", "content-range"),
  "Access-Control-Allow-Methods": "GET, HEAD, PUT, POST, OPTIONS",
  "Access-Control-Expose-Headers": "accept-ranges, content-length, content-range",
  "Access-Control-Max-Age": "86400",
};

/** Was der Browser anzeigen darf. Alles andere gibt es nur zum Speichern, damit keine fremde Seite unter dieser Adresse läuft. */
const ANZEIGBAR = /^(image\/(jpeg|png|webp|gif)|application\/(pdf|json))$/;

async function holen(schein: Lesefahrschein & { bis: number }, req: Request): Promise<Response> {
  const range = req.headers.get("Range");
  // Unverpackt: Sonst stimmt die Länge nicht mit dem überein, was ankommt.
  const headers = { "Accept-Encoding": "identity", ...(range && { Range: range }) };
  const weg = inhaltsweg(schein.drive, schein.item);

  let datei: Response | null = null;
  if (schein.vorschau) {
    datei = await beharrlich(() => graph(weg.replace(/content$/, "thumbnails/0/large/content"), { headers }), { versuche: 3 });
    if (!datei.ok) {
      // Zu manchen Bildern gibt es keine Vorschau; das ganze Bild tut es auch.
      await datei.body?.cancel();
      datei = null;
    }
  }
  datei ??= await beharrlich(() => graph(weg, { headers }), { versuche: 3 });
  if (datei.status === 404) throw new Abweisung("Diese Datei gibt es nicht mehr.", 404);
  if (!datei.ok) throw new Error(`SharePoint: ${await graphReason(datei)}`);

  const art = (datei.headers.get("Content-Type") ?? "").split(";")[0].trim();
  const kopf = new Headers({
    ...KOPF,
    "Content-Type": ANZEIGBAR.test(art) ? art : "application/octet-stream",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": `private, max-age=${Math.max(0, Math.floor((schein.bis - Date.now()) / 1000))}`,
    "Content-Disposition": schein.name
      ? `attachment; filename*=UTF-8''${encodeURIComponent(schein.name)}`
      : ANZEIGBAR.test(art) ? "inline" : "attachment",
  });
  for (const name of ["Content-Length", "Content-Range", "Accept-Ranges"]) {
    const wert = datei.headers.get(name);
    if (wert) kopf.set(name, wert);
  }
  if (req.method === "HEAD") {
    await datei.body?.cancel();
    return new Response(null, { status: datei.status, headers: kopf });
  }
  return new Response(datei.body, { status: datei.status, headers: kopf });
}

async function annehmen(schein: Schreibfahrschein, req: Request): Promise<Response> {
  const bereich = req.headers.get("Content-Range") ?? "";
  const [, von, bis, gesamt] = (/^bytes (\d+)-(\d+)\/(\d+)$/.exec(bereich) ?? []).map(Number);
  if (!(gesamt > 0) || bis < von || bis >= gesamt) throw new Abweisung("Der Kopf Content-Range fehlt oder stimmt nicht.", 400);
  if (bis - von + 1 > MAX_STUECK) throw new Abweisung("Dieses Stück ist zu gross.", 413);
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (bytes.byteLength !== bis - von + 1) throw new Abweisung("Das Stück ist unvollständig angekommen.", 400);

  const amStueck = bytes.byteLength === gesamt;
  if (!amStueck && !schein.sitzung) throw new Abweisung("Diese Datei muss in einem Stück kommen.", 409);
  const antwort = amStueck ? await hochladenAmStueck(schein, bytes) : await stueckHochladen(schein.sitzung!, bereich, bytes);
  if (!antwort.ok) {
    const grund = await graphReason(antwort);
    console.error(`datei: Hochladen abgelehnt (${antwort.status}): ${grund}`);
    return json({ error: `SharePoint: ${grund}` }, antwort.status, KOPF);
  }
  if (antwort.status === 202) return json({}, 202, KOPF);
  const { id, name, size, file } = await antwort.json() as DriveItem;
  return json({ id, name, size, file }, antwort.status, KOPF);
}

/** Mehr nimmt SharePoint in einem Stück ohne Umwege nicht an, und am Lagerplatz lüde es niemand. */
const MAX_BANDDATEI = 10 * 1024 * 1024;

async function inDenBand(schein: Bandfahrschein, req: Request): Promise<Response> {
  const pfad = new URL(req.url).searchParams.get("pfad") ?? "";
  // Erst hier geladen: Bilder zu zeigen braucht keine Datenbank und soll darauf nicht warten.
  const { dienstzugang } = await import("../_shared/datenbank.ts");
  const db = dienstzugang();
  const { data: antrag, error } = await db.from("library_requests")
    .select("presentation_id, plate_id").eq("id", schein.antrag).in("status", ["building", "revising"]).maybeSingle();
  if (error) throw new Error(error.message);
  const kennung = antrag?.presentation_id ?? antrag?.plate_id;
  if (!kennung) throw new Abweisung("Dieser Antrag ist gerade nicht in Arbeit.", 409);
  const fund = gehoertDazu(pfad, zielVon(kennung));
  if (!fund) throw new Abweisung(`„${pfad}“ gehört nicht zu ${kennung}.`, 400);
  if (fund.quelle) {
    const { data: vorhanden, error: unklar } = await db.from("library_sources").select("id").eq("id", fund.quelle).maybeSingle();
    if (unklar) throw new Error(unklar.message);
    if (vorhanden) throw new Abweisung(`Die Quelle „${fund.quelle}“ steht schon im Register und gehört allen Bänden. Nimm sie, wie sie ist.`, 409);
  }
  if (Number(req.headers.get("Content-Length") ?? 0) > MAX_BANDDATEI) throw new Abweisung("Die Datei ist grösser als 10 MB.", 413);
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (!bytes.byteLength || bytes.byteLength > MAX_BANDDATEI) throw new Abweisung("Die Datei ist leer oder grösser als 10 MB.", 413);
  const weg = [...schein.ordner.split("/"), ...pfad.split("/")].map(encodeURIComponent).join("/");
  const antwort = await beharrlich(() => hochladenAmStueck({ ort: `/drives/${schein.drive}/root:/${weg}:`, konflikt: "replace" }, bytes), { versuche: 4 });
  if (!antwort.ok) throw new Error(`SharePoint: ${await graphReason(antwort)}`);
  await antwort.body?.cancel();
  return json({ abgelegt: pfad }, 200, KOPF);
}

bediene("datei", async (req) => {
  const schein = await fahrscheinPruefen(new URL(req.url).searchParams.get("schein"));
  if (!schein) throw new Abweisung("Diese Adresse gilt nicht mehr. Lade die Seite neu.", 403);
  if (schein.art === "lesen" && (req.method === "GET" || req.method === "HEAD")) return await holen(schein, req);
  if (schein.art === "schreiben" && req.method === "PUT") return await annehmen(schein, req);
  if (schein.art === "band" && req.method === "PUT") return await inDenBand(schein, req);
  // Erst hier geladen, wie in inDenBand.
  if (schein.art === "website") return json(await (await import("./website.ts")).websiteFuellen(schein, req), 200, KOPF);
  throw new Abweisung("Das geht mit dieser Adresse nicht.", 405);
}, { kopf: KOPF, oeffentlich: true });
