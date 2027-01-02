import { SCHLUESSEL_FEHLT } from "../_shared/deepl.ts";
import { rahmenUebersetzen, seiteUebersetzen } from "../_shared/uebersetzung.ts";
// @deno-types="../_shared/rahmentexte.d.mts"
import { RAHMENARTEN } from "../_shared/rahmentexte.mjs";
import { Abweisung, bediene, json } from "../_shared/http.ts";
import { angemeldet, hatEinesDerRechte } from "../_shared/authz.ts";

/**
 * Übersetzt eine Seite – oder Menü und Rahmentexte – aus dem Deutschen ins
 * Englische und Französische und legt das Ergebnis als Entwurf der Maschine ab
 * (is_machine). Durchsehen und für gut befinden muss es ein Mensch, in der
 * Seitenverwaltung.
 *
 * Aufruf (angemeldet, mit dem Recht, Seiten zu bearbeiten):
 *   { art: "seite",  pageId: "<uuid>", sprachen?: ["en", "fr"], nurGeaendertes?: true }
 *   { art: "rahmen", arten?: ["menu", "source", …], sprachen?: ["en", "fr"] }
 *
 * `nurGeaendertes` lässt die Übersetzung stehen, wo das Deutsche gleich
 * geblieben ist, auch von Hand korrigierte Stellen.
 *
 * „rahmen" meint die kurzen Texte ausserhalb der Seiten: Menüpunkte,
 * Untertitel und Fuss, Bildbeschreibungen, Besucherhinweise, Quellen
 * (_shared/rahmentexte.mjs). Literaturangaben unter den Quellen lässt die
 * Maschine stehen.
 *
 * Als Funktion und nicht im Browser, weil der DeepL-Schlüssel sonst in jedem
 * Browser stünde. Er liegt als Geheimnis DEEPL_API_KEY bei Supabase; fehlt
 * er, sagt die Funktion das – übersetzen lässt sich dann weiter von Hand.
 */

const SPRACHEN = ["en", "fr"];

bediene("translate-page", async (req) => {
  const { user, admin } = await angemeldet(req);

  const body = (await req.json().catch(() => null)) as { art?: unknown; pageId?: unknown; sprachen?: unknown; arten?: unknown; nurGeaendertes?: unknown } | null;
  const art = body?.art === "rahmen" ? "rahmen" : "seite";
  const gewuenscht = Array.isArray(body?.sprachen) ? body.sprachen.filter((s): s is string => typeof s === "string") : SPRACHEN;
  const sprachen = SPRACHEN.filter((s) => gewuenscht.includes(s));
  if (sprachen.length === 0) throw new Abweisung("Keine gültige Zielsprache angegeben (en, fr).", 400);

  // Dieselben Rechte wie beim Schreiben von Hand (Policies der Tabellen).
  // Bei den kurzen Texten je Art: Wer nur die Quellen pflegt, übersetzt nur
  // die Quellen (site_text_translation_editable in der Datenbank).
  const gewuenschteArten = Array.isArray(body?.arten) ? body.arten.filter((a): a is string => typeof a === "string") : null;
  const arten: string[] = [];
  if (art === "rahmen") {
    const alles = await hatEinesDerRechte(admin, user.id, ["site.layout_edit"]);
    for (const a of RAHMENARTEN) {
      if (gewuenschteArten && !gewuenschteArten.includes(a.art)) continue;
      if (alles || (a.recht && await hatEinesDerRechte(admin, user.id, [a.recht]))) arten.push(a.art);
    }
    if (arten.length === 0) throw new Abweisung("Keine Berechtigung, diese Texte zu ändern");
  } else if (!(await hatEinesDerRechte(admin, user.id, ["site.content_edit", "site.layout_edit"]))) {
    throw new Abweisung("Keine Berechtigung, Seiten zu bearbeiten");
  }

  // Erst nach der Anmeldung: Ob ein Schlüssel hinterlegt ist, geht
  // Unbefugte nichts an.
  const schluessel = Deno.env.get("DEEPL_API_KEY") ?? "";
  if (!schluessel.trim()) throw new Abweisung(SCHLUESSEL_FEHLT, 409);

  if (art === "rahmen") return json({ ok: true, sprachen: await rahmenUebersetzen(admin, arten, sprachen, schluessel) });
  if (typeof body?.pageId !== "string" || !body.pageId) throw new Abweisung("pageId erforderlich", 400);
  return json({ ok: true, sprachen: await seiteUebersetzen(admin, body.pageId, sprachen, schluessel, { wer: user.id, nurGeaendertes: body.nurGeaendertes === true }) });
});
