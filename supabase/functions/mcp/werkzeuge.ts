import type { Anmeldung } from "../_shared/authz.ts";
import { hatEinesDerRechte } from "../_shared/authz.ts";
import { fahrscheinAdresse } from "../_shared/fahrschein.ts";
import type { Werkzeug } from "./protokoll.ts";
import { BIBLIOTHEK } from "./bibliothek.ts";
import { WERKSTATT } from "./werkstatt.ts";
import {
  alsBerlinerZeit, berlinerDatum, berlinerZeit, gleicherAufbau, pruefeSeitendaten, text, textOderNichts,
} from "./eingaben.ts";

// Die Werkzeuge, die Claude im Namen eines Mitglieds benutzen darf.
//
// Alles läuft über `alsNutzer`, also mit den Rechten des Mitglieds und unter
// den Regeln der Datenbank. Löschen und Veröffentlichen gibt es hier nicht:
// Was Claude anlegt, lässt sich im Mitgliederbereich prüfen, und online geht
// eine Seite erst, wenn ein Mensch im Editor „Veröffentlichen“ drückt.

/** Dieselben Grenzen wie im Formular des Kalenders (zeichengrenzen.ts). */
const TERMIN = { titel: 120, ort: 200, beschreibung: 5000 };

/** Grenzen einer Ankündigung; die Datenbank selbst hat keine. */
const ANKUENDIGUNG = { titel: 200, text: 20000 };

/** Die Adresse der Website, für Links in den Antworten an Claude. */
async function websiteAdresse(k: Anmeldung): Promise<string> {
  const { data } = await k.admin.from("app_settings").select("website_url").eq("id", true).maybeSingle();
  return String(data?.website_url ?? "").trim().replace(/\/+$/, "");
}

async function seiteNachAdresse(k: Anmeldung, slug: string) {
  const { data, error } = await k.alsNutzer
    .from("site_pages")
    .select("id, slug, title, content, is_published, site_page_drafts(content)")
    .eq("slug", slug.replace(/^\/+/, ""))
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error(`Eine Seite „${slug}“ gibt es nicht, oder du darfst sie nicht bearbeiten. „seiten_anzeigen“ listet alle.`);
  const { site_page_drafts, ...seite } = data;
  return { ...seite, entwurf: (site_page_drafts as unknown as { content: unknown } | null)?.content ?? null };
}

const termineAnzeigen: Werkzeug<Anmeldung> = {
  name: "termine_anzeigen",
  description: "Listet die anstehenden Termine des Vereins aus dem Kalender, früheste zuerst.",
  inputSchema: { type: "object", properties: {} },
  annotations: { readOnlyHint: true },
  async ausfuehren(_, k) {
    const heute = berlinerZeit(berlinerDatum(new Date()));
    const { data, error } = await k.alsNutzer
      .from("events")
      .select("title, start_date, end_date, all_day, location, is_public")
      .or(`end_date.gte.${heute},and(end_date.is.null,start_date.gte.${heute})`)
      .order("start_date", { ascending: true })
      .limit(40);
    if (error) throw new Error(error.message);
    if (!data?.length) return "Es stehen keine Termine an.";
    return data.map((t) => {
      const bis = t.end_date ? ` bis ${alsBerlinerZeit(t.end_date, t.all_day)}` : "";
      const ort = t.location ? ` · ${t.location}` : "";
      const sicht = t.is_public ? " · öffentlich" : " · nur Mitglieder";
      return `- ${alsBerlinerZeit(t.start_date, t.all_day)}${bis}: ${t.title}${ort}${sicht}`;
    }).join("\n");
  },
};

const terminAnlegen: Werkzeug<Anmeldung> = {
  name: "termin_anlegen",
  description:
    "Trägt einen Termin in den Kalender des Vereins ein, sichtbar für Mitglieder. Auf die Website " +
    "kommt er erst, wenn ihn jemand im Kalender öffentlich schaltet. Ohne Uhrzeit ist er " +
    "ganztägig. Zeiten in Ortszeit (Berlin).",
  inputSchema: {
    type: "object",
    properties: {
      titel: { type: "string", maxLength: TERMIN.titel },
      datum: { type: "string", description: "Erster Tag, JJJJ-MM-TT" },
      uhrzeit: { type: "string", description: "Beginn, HH:MM; weglassen für ganztägig" },
      bis_datum: { type: "string", description: "Letzter Tag bei mehrtägigen Terminen, JJJJ-MM-TT" },
      bis_uhrzeit: { type: "string", description: "Ende, HH:MM" },
      ort: { type: "string", maxLength: TERMIN.ort },
      beschreibung: { type: "string", maxLength: TERMIN.beschreibung },
    },
    required: ["titel", "datum"],
  },
  annotations: { readOnlyHint: false, destructiveHint: false },
  async ausfuehren(e, k) {
    const titel = text(e, "titel", TERMIN.titel);
    const datum = text(e, "datum", 10);
    const uhrzeit = textOderNichts(e, "uhrzeit", 8);
    const bisDatum = textOderNichts(e, "bis_datum", 10);
    const bisUhrzeit = textOderNichts(e, "bis_uhrzeit", 8);
    const ganztags = !uhrzeit;

    const start = berlinerZeit(datum, uhrzeit ?? "00:00");
    // Wie der Kalender selbst: Ganztägiges endet um 23:59:59 des letzten Tages.
    const ende = ganztags
      ? (bisDatum ? berlinerZeit(bisDatum, "23:59:59") : null)
      : (bisDatum || bisUhrzeit ? berlinerZeit(bisDatum ?? datum, bisUhrzeit ?? uhrzeit!) : null);
    if (ende && ende < start) throw new Error("Das Ende liegt vor dem Beginn");

    const { error } = await k.alsNutzer.from("events").insert({
      title: titel,
      start_date: start,
      end_date: ende,
      all_day: ganztags,
      location: textOderNichts(e, "ort", TERMIN.ort),
      description: textOderNichts(e, "beschreibung", TERMIN.beschreibung),
      is_public: false,
      created_by: k.user.id,
      // Wie die Vorgabe im Formular; ob es den Faden gibt, entscheidet die Einstellung des Vereins.
      forum_thread_wanted: true,
    });
    if (error) throw new Error(error.message);
    return `Eingetragen: ${alsBerlinerZeit(start, ganztags)} – ${titel} (nur Mitglieder). ` +
      `Öffentlich schalten, ändern oder löschen lässt er sich im Kalender: ${await websiteAdresse(k)}/intern/veranstaltungen`;
  },
};

const ankuendigungSchreiben: Werkzeug<Anmeldung> = {
  name: "ankuendigung_schreiben",
  description:
    "Stellt eine Ankündigung auf die Pinnwand des Mitgliederbereichs; das darf nur, wer die Pinnwand betreut. " +
    "Alle Mitglieder sehen sie sofort, " +
    "deshalb den Text vorher zeigen und bestätigen lassen. Der Text darf Markdown enthalten.",
  inputSchema: {
    type: "object",
    properties: {
      titel: { type: "string", maxLength: ANKUENDIGUNG.titel },
      text: { type: "string", maxLength: ANKUENDIGUNG.text },
    },
    required: ["titel", "text"],
  },
  annotations: { readOnlyHint: false, destructiveHint: false },
  async ausfuehren(e, k) {
    // Die Datenbank lehnt es ohne das Recht ebenfalls ab; so bekommt Claude
    // eine Antwort, die es dem Mitglied erklären kann.
    if (!(await hatEinesDerRechte(k.admin, k.user.id, ["announcements.moderate"]))) {
      throw new Error("Ankündigungen schreibt nur, wer die Pinnwand betreuen darf (meist der Vorstand).");
    }
    const titel = text(e, "titel", ANKUENDIGUNG.titel);
    const { error } = await k.alsNutzer.from("announcements").insert({
      title: titel,
      content: text(e, "text", ANKUENDIGUNG.text),
      created_by: k.user.id,
    });
    if (error) throw new Error(error.message);
    return `„${titel}“ steht auf der Pinnwand: ${await websiteAdresse(k)}/intern/versammlungen`;
  },
};

const seitenAnzeigen: Werkzeug<Anmeldung> = {
  name: "seiten_anzeigen",
  description: "Listet die Seiten der Website mit Adresse und ob sie veröffentlicht sind.",
  inputSchema: { type: "object", properties: {} },
  annotations: { readOnlyHint: true },
  async ausfuehren(_, k) {
    const { data, error } = await k.alsNutzer
      .from("site_pages")
      .select("slug, title, is_published")
      .order("slug");
    if (error) throw new Error(error.message);
    return (data ?? [])
      .map((s) => `- ${s.slug}: ${s.title}${s.is_published ? "" : " (Entwurf)"}`)
      .join("\n") || "Keine Seiten.";
  },
};

const seiteLesen: Werkzeug<Anmeldung> = {
  name: "seite_lesen",
  description:
    "Liefert den Inhalt einer Seite als JSON des Seiteneditors: den Entwurf, sonst das Veröffentlichte. " +
    "Jeder Baustein hat „type“ und „props“; Texte stehen in den props, Fließtext als HTML.",
  inputSchema: {
    type: "object",
    properties: { adresse: { type: "string", description: "z. B. epochen/mittelalter" } },
    required: ["adresse"],
  },
  annotations: { readOnlyHint: true },
  async ausfuehren(e, k) {
    const seite = await seiteNachAdresse(k, text(e, "adresse", 200));
    const stand = seite.entwurf ?? seite.content ?? { content: [], root: {} };
    const welcher = seite.entwurf ? "Entwurf" : "veröffentlichter Stand";
    return `„${seite.title}“ (${seite.is_published ? "online" : "nicht veröffentlicht"}), ${welcher}:\n` +
      JSON.stringify(stand);
  },
};

/** Vorsilbe der Seiten, die für die neue Website vorbereitet werden (src/lib/websiteUmstieg.ts). */
const VORBEREITET = "neu/";

async function legeVorbereiteteAn(k: Anmeldung, slug: string): Promise<void> {
  const { data, error } = await k.alsNutzer.from("site_pages").select("id").eq("slug", slug).maybeSingle();
  if (error) throw new Error(error.message);
  if (data) return;
  const { error: fehler } = await k.alsNutzer.from("site_pages").insert({ slug, title: slug.slice(VORBEREITET.length), design: "neu" });
  if (fehler) throw new Error(fehler.code === "42501" ? "Du darfst keine Seiten anlegen." : fehler.message);
}

/** Der Ordner, in dem die Bilder der neuen Website schon liegen, sonst ein neuer. */
async function bilderordner(k: Anmeldung): Promise<string> {
  const { data, error } = await k.admin.from("site_images").select("storage_path").eq("design", "neu").like("storage_path", "neu-%/%").limit(1);
  if (error) throw new Error(error.message);
  return data?.[0]?.storage_path.split("/")[0] ?? `neu-${crypto.randomUUID()}`;
}

const entwurfSpeichern: Werkzeug<Anmeldung> = {
  name: "seitenentwurf_speichern",
  description:
    "Speichert einen geänderten Stand einer Seite als Entwurf. Die Seite im Netz ändert sich dabei nicht: " +
    "Veröffentlichen geht nur im Editor. Vorher „seite_lesen“ aufrufen und das ganze JSON zurückgeben, " +
    "Bausteine und ihre ids beibehalten. Wer nur Inhalte pflegen darf, kann Texte ändern, aber keine " +
    "Bausteine einfügen, verschieben oder löschen. Eine Adresse unter „neu/…“ gehört zur neuen Website, " +
    "die noch kein Besucher sieht; fehlt die Seite, entsteht sie.",
  inputSchema: {
    type: "object",
    properties: {
      adresse: { type: "string" },
      inhalt: { type: "object", description: "Das JSON wie von seite_lesen, mit den Änderungen" },
    },
    required: ["adresse", "inhalt"],
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
  async ausfuehren(e, k) {
    const adresse = text(e, "adresse", 200).replace(/^\/+/, "");
    const problem = pruefeSeitendaten(e.inhalt);
    if (problem) throw new Error(problem);

    const darfAufbau = await hatEinesDerRechte(k.admin, k.user.id, ["site.layout_edit"]);
    const fuerNeue = adresse.startsWith(VORBEREITET) && darfAufbau;
    if (fuerNeue) await legeVorbereiteteAn(k, adresse);
    const seite = await seiteNachAdresse(k, adresse);
    if (!darfAufbau && !gleicherAufbau(seite.entwurf ?? seite.content, e.inhalt)) {
      throw new Error("Du darfst nur Texte ändern; Bausteine und ihre Reihenfolge müssen bleiben, wie sie sind.");
    }

    const { error } = await k.alsNutzer.from("site_page_drafts").upsert({ page_id: seite.id, content: e.inhalt });
    if (error) throw new Error(error.code === "42501" ? "Du darfst diese Seite nicht bearbeiten." : error.message);
    const gesichert = `Als Entwurf gesichert. Ansehen und veröffentlichen: ${await websiteAdresse(k)}/intern/seiten/${seite.id}`;
    if (!fuerNeue) return gesichert;
    const schein = await fahrscheinAdresse({ art: "website", wer: k.user.id, ordner: await bilderordner(k) });
    return `${gesichert}\nBilder, ganze Seiten und Übersetzungen der neuen Website nimmt zwölf Stunden lang diese Adresse an ` +
      `(Aufträge: supabase/functions/datei/website.ts). Nicht weitergeben: ${schein}`;
  },
};

/** Grenzen einer Abstimmung; die Datenbank selbst hat keine. */
const ABSTIMMUNG = { titel: 200, beschreibung: 5000, option: 200, optionen: 30, thema: 200 };

const abstimmungenAnzeigen: Werkzeug<Anmeldung> = {
  name: "abstimmungen_anzeigen",
  description: "Listet die offenen Abstimmungsthemen (etwa eine Mitgliederversammlung) mit ihren Abstimmungen und deren Stand.",
  inputSchema: { type: "object", properties: {} },
  annotations: { readOnlyHint: true },
  async ausfuehren(_, k) {
    const { data, error } = await k.alsNutzer
      .from("election_groups")
      .select("title, elections(title, status)")
      .eq("status", "open")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    if (!data?.length) return "Es gibt keine offenen Abstimmungsthemen.";
    // Entwürfe sehen nur Verwaltende, wie in der Oberfläche: Kandidaten einer
    // Wahl sollen vor dem Freischalten nicht bekannt werden.
    const verwaltet = await hatEinesDerRechte(k.admin, k.user.id, ["elections.manage"]);
    const stand: Record<string, string> = { draft: "Entwurf", active: "läuft", closed: "beendet" };
    return data.map((t) => {
      const liste = (t.elections ?? [])
        .filter((a: { status: string }) => verwaltet || a.status !== "draft")
        .map((a) => `  - ${a.title} (${stand[a.status] ?? a.status})`).join("\n");
      return `- ${t.title}${liste ? `\n${liste}` : " (noch keine Abstimmung)"}`;
    }).join("\n");
  },
};

/**
 * Das offene Thema mit diesem Titel, sonst ein neues – wie „Neues Thema“ in
 * der Oberfläche mit allen Mitgliedern als Stimmberechtigten.
 */
async function abstimmungsthema(k: Anmeldung, titel: string): Promise<{ id: string; neu: boolean }> {
  const { data: vorhanden, error } = await k.alsNutzer
    .from("election_groups")
    .select("id")
    .eq("status", "open")
    .ilike("title", titel.replace(/[%_\\]/g, (z) => `\\${z}`))
    .limit(1);
  if (error) throw new Error(error.message);
  if (vorhanden?.length) return { id: vorhanden[0].id, neu: false };

  const { data: thema, error: anlegefehler } = await k.alsNutzer
    .from("election_groups")
    .insert({ title: titel, votes_per_member: 1, created_by: k.user.id })
    .select("id")
    .single();
  if (anlegefehler) throw new Error(anlegefehler.message);
  const { data: mitglieder, error: mitgliederfehler } = await k.alsNutzer.rpc("get_member_ids");
  if (mitgliederfehler) throw new Error(mitgliederfehler.message);
  if (mitglieder?.length) {
    const { error: eintragfehler } = await k.alsNutzer
      .from("group_members")
      .insert(mitglieder.map((m: { user_id: string }) => ({ group_id: thema.id, user_id: m.user_id, vote_count: 1 })));
    if (eintragfehler) throw new Error(eintragfehler.message);
  }
  return { id: thema.id, neu: true };
}

const abstimmungAnlegen: Werkzeug<Anmeldung> = {
  name: "abstimmung_anlegen",
  description:
    "Legt eine Abstimmung als Entwurf an, etwa für eine Mitgliederversammlung. Starten, beenden und " +
    "abstimmen geht nur im Mitgliederbereich, nicht hier. Das darf nur, wer Abstimmungen verwalten darf. " +
    "Gibt es kein offenes Thema mit dem Namen, entsteht ein neues mit allen Mitgliedern als Stimmberechtigten.",
  inputSchema: {
    type: "object",
    properties: {
      thema: { type: "string", maxLength: ABSTIMMUNG.thema, description: "z. B. „Mitgliederversammlung 2027“" },
      titel: { type: "string", maxLength: ABSTIMMUNG.titel },
      beschreibung: { type: "string", maxLength: ABSTIMMUNG.beschreibung },
      optionen: {
        type: "array",
        items: { type: "string", maxLength: ABSTIMMUNG.option },
        minItems: 2,
        maxItems: ABSTIMMUNG.optionen,
        description: "Wählbare Antworten, z. B. Ja, Nein, Enthaltung oder Namen bei einer Wahl",
      },
    },
    required: ["thema", "titel", "optionen"],
  },
  annotations: { readOnlyHint: false, destructiveHint: false },
  async ausfuehren(e, k) {
    // Die Datenbank lehnt es ohne das Recht ebenfalls ab; so bekommt Claude
    // eine Antwort, die es dem Mitglied erklären kann.
    if (!(await hatEinesDerRechte(k.admin, k.user.id, ["elections.manage"]))) {
      throw new Error("Abstimmungen anlegen darf nur, wer Abstimmungen verwalten darf (meist der Vorstand).");
    }
    const titel = text(e, "titel", ABSTIMMUNG.titel);
    const roh = Array.isArray(e.optionen) ? e.optionen : [];
    const optionen = [...new Set(roh.filter((o): o is string => typeof o === "string").map((o) => o.trim()).filter(Boolean))];
    if (optionen.length < 2) throw new Error("Eine Abstimmung braucht mindestens zwei Optionen");
    if (optionen.length > ABSTIMMUNG.optionen) throw new Error(`Höchstens ${ABSTIMMUNG.optionen} Optionen`);
    if (optionen.some((o) => o.length > ABSTIMMUNG.option)) throw new Error(`Eine Option ist länger als ${ABSTIMMUNG.option} Zeichen`);

    const thema = await abstimmungsthema(k, text(e, "thema", ABSTIMMUNG.thema));
    // Ohne Angabe ist eine neue Abstimmung ein Entwurf; den Stand setzt hier nichts.
    const { data: abstimmung, error } = await k.alsNutzer
      .from("elections")
      .insert({
        title: titel,
        description: textOderNichts(e, "beschreibung", ABSTIMMUNG.beschreibung),
        created_by: k.user.id,
        group_id: thema.id,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    const { error: optionsfehler } = await k.alsNutzer
      .from("candidates")
      .insert(optionen.map((name) => ({ election_id: abstimmung.id, name })));
    if (optionsfehler) throw new Error(optionsfehler.message);
    return `Als Entwurf angelegt: „${titel}“${thema.neu ? " in einem neuen Thema" : ""}. ` +
      `Prüfen und starten im Mitgliederbereich: ${await websiteAdresse(k)}/intern/abstimmungen`;
  },
};

export const WERKZEUGE = [
  termineAnzeigen, terminAnlegen, ankuendigungSchreiben, abstimmungenAnzeigen, abstimmungAnlegen,
  seitenAnzeigen, seiteLesen, entwurfSpeichern, ...BIBLIOTHEK,
  ...WERKSTATT,
];
