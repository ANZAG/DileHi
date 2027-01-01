import { parse, stringify } from "https://esm.sh/yaml@2.9.1";
import type { Anmeldung } from "../_shared/authz.ts";
import { hatEinesDerRechte } from "../_shared/authz.ts";
import { ensureFolder, graph, graphReason, isInFolder, resolveTarget, type DriveItem } from "../_shared/sharepoint.ts";
import type { Werkzeug } from "./protokoll.ts";
import { berlinerDatum, text, textOderNichts } from "./eingaben.ts";
import { THEMEN_ORDNER, themaSpeichern, type Ablage, type Datei, type Eigentum } from "./themen.ts";

// Die Werkzeuge für die Wissensbibliothek: nachschlagen wie in der Oberfläche,
// schreiben nur eigene Themenseiten als Datei im Entwurfsordner in SharePoint.

async function nurLeser(k: Anmeldung): Promise<void> {
  if (!(await hatEinesDerRechte(k.admin, k.user.id, ["library.read", "library.manage"]))) {
    throw new Error("Die Wissensbibliothek darfst du nicht lesen.");
  }
}

/** Wo der Ordner der Wissensbibliothek in SharePoint liegt. */
export async function bibliotheksordner(k: Anmeldung) {
  const { data } = await k.admin.from("library_settings").select("site_url, folder").maybeSingle();
  if (!data?.site_url) throw new Error("Für die Wissensbibliothek ist noch keine SharePoint-Website eingetragen.");
  return { ziel: await resolveTarget(data.site_url), ordner: String(data.folder ?? "Bibliothek").replace(/^\/+|\/+$/g, "") };
}

async function ablage(k: Anmeldung): Promise<Ablage> {
  const { ziel, ordner } = await bibliotheksordner(k);
  const drive = `/drives/${ziel.driveId}`;
  const amWeg = (weg: string) => `${drive}/root:/${`${ordner}/${weg}`.split("/").map(encodeURIComponent).join("/")}`;
  const amEintrag = (id: string) => `${drive}/items/${encodeURIComponent(id)}`;

  const antwort = async (resp: Response) => {
    if (!resp.ok) throw new Error(`SharePoint: ${await graphReason(resp)}`);
    return await resp.json() as DriveItem & { cTag?: string };
  };
  const eintrag = async (adresse: string) => {
    const resp = await graph(adresse);
    return resp.status === 404 ? null : antwort(resp);
  };
  const alsDatei = (i: DriveItem & { cTag?: string }): Datei => ({ id: i.id, fassung: String(i.cTag ?? "").replace(/"/g, "") });
  const schreiben = async (adresse: string, inhalt: string) => alsDatei(await antwort(
    await graph(adresse, { method: "PUT", body: inhalt, headers: { "Content-Type": "text/markdown; charset=utf-8" } }),
  ));

  return {
    async suchen(weg) {
      const i = await eintrag(amWeg(weg));
      return i ? alsDatei(i) : null;
    },
    async holen(id) {
      const i = await eintrag(amEintrag(id));
      return i && isInFolder(i.parentReference?.path?.toLowerCase(), ordner.toLowerCase()) ? alsDatei(i) : null;
    },
    async lesen(id) {
      const resp = await graph(`${amEintrag(id)}/content`);
      if (!resp.ok) throw new Error("SharePoint: Die Datei ließ sich nicht lesen.");
      return resp.text();
    },
    async anlegen(weg, inhalt) {
      const [, kuerzel] = weg.split("/");
      await ensureFolder(ziel, THEMEN_ORDNER, ordner);
      await ensureFolder(ziel, kuerzel, `${ordner}/${THEMEN_ORDNER}`);
      return schreiben(`${amWeg(weg)}:/content?@microsoft.graph.conflictBehavior=fail`, inhalt);
    },
    ersetzen: (id, inhalt) => schreiben(`${amEintrag(id)}/content`, inhalt),
  };
}

function eigentum(k: Anmeldung): Eigentum {
  const tabelle = () => k.admin.from("library_topic_authors");
  const pruefen = (error: { message: string } | null) => {
    if (error) throw new Error(error.message);
  };
  return {
    async von(thema) {
      const { data, error } = await tabelle().select("created_by, item_id").eq("topic_id", thema).maybeSingle();
      pruefen(error);
      return data;
    },
    async reservieren(thema, mitglied) {
      const { error } = await tabelle().insert({ topic_id: thema, created_by: mitglied });
      if (error?.code === "23505") return false;
      pruefen(error);
      return true;
    },
    async merken(thema, dateiId) {
      pruefen((await tabelle().update({ item_id: dateiId }).eq("topic_id", thema)).error);
    },
    async freigeben(thema) {
      pruefen((await tabelle().delete().eq("topic_id", thema)).error);
    },
  };
}

/** Die Kennungen der Themen, die dieses Mitglied über Claude angelegt hat. */
async function eigeneThemen(k: Anmeldung): Promise<string[]> {
  const { data, error } = await k.admin.from("library_topic_authors").select("topic_id").eq("created_by", k.user.id);
  if (error) throw new Error(error.message);
  return (data ?? []).map((z: { topic_id: string }) => z.topic_id);
}

const suchen: Werkzeug<Anmeldung> = {
  name: "bibliothek_suchen",
  description: "Sucht in der Wissensbibliothek des Vereins nach Themenseiten, Belegkarten, Bildtafeln und Quellen.",
  inputSchema: { type: "object", properties: { frage: { type: "string", maxLength: 200 } }, required: ["frage"] },
  annotations: { readOnlyHint: true },
  async ausfuehren(e, k) {
    await nurLeser(k);
    const { data, error } = await k.alsNutzer.rpc("library_search", { _q: text(e, "frage", 200) });
    if (error) throw new Error(error.message);
    const art: Record<string, string> = { topic: "Thema", card: "Karte", plate: "Tafel", source: "Quelle" };
    return (data ?? []).slice(0, 25)
      .map((t: { kind: string; id: string; title: string; summary: string | null }) =>
        `- ${art[t.kind] ?? t.kind} ${t.id}: ${t.title}${t.summary ? ` – ${t.summary}` : ""}`)
      .join("\n") || "Nichts gefunden.";
  },
};

const uebersicht: Werkzeug<Anmeldung> = {
  name: "bibliothek_uebersicht",
  description:
    "Ohne Angabe: die Darstellungen der Wissensbibliothek mit ihren Kapiteln. Mit „darstellung“: deren " +
    "Themenseiten; „(deins)“ markiert die, die du selbst angelegt hast.",
  inputSchema: { type: "object", properties: { darstellung: { type: "string", description: "Kürzel, z. B. NAS15" } } },
  annotations: { readOnlyHint: true },
  async ausfuehren(e, k) {
    await nurLeser(k);
    const kuerzel = textOderNichts(e, "darstellung", 10);
    if (!kuerzel) {
      const { data, error } = await k.alsNutzer.from("library_presentations").select("id, title, chapters").order("sort_order");
      if (error) throw new Error(error.message);
      return (data ?? []).map((d) =>
        `- ${d.id}: ${d.title}\n  Kapitel: ${((d.chapters ?? []) as { nr: number; titel?: string }[])
          .map((c) => `${c.nr} ${c.titel ?? ""}`.trim()).join(", ")}`).join("\n") || "Noch keine Darstellung.";
    }
    const { data, error } = await k.alsNutzer
      .from("library_topics").select("id, title, chapter").eq("presentation_id", kuerzel)
      .order("chapter").order("sort_order");
    if (error) throw new Error(error.message);
    const eigene = await eigeneThemen(k);
    const zeilen = (data ?? []).map((t) => `- Kapitel ${t.chapter}: ${t.id} – ${t.title}${eigene.includes(t.id) ? " (deins)" : ""}`);
    const offen = eigene.filter((id) => id.startsWith(`${kuerzel}-`) && !(data ?? []).some((t) => t.id === id));
    return [...zeilen, ...offen.map((id) => `- Entwurf, noch nicht eingelesen: ${id} (deins)`)].join("\n") || "Keine Themenseiten.";
  },
};

const lesen: Werkzeug<Anmeldung> = {
  name: "bibliothek_thema_lesen",
  description:
    "Liest eine Themenseite. Eigene kommen als Datei mit ihrer „fassung“ (zum Überschreiben nötig), " +
    "alle anderen nur zum Lesen.",
  inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
  annotations: { readOnlyHint: true },
  async ausfuehren(e, k) {
    await nurLeser(k);
    const id = text(e, "id", 90);
    const eintrag = await eigentum(k).von(id);
    if (eintrag?.created_by === k.user.id && eintrag.item_id) {
      const dateien = await ablage(k);
      const datei = await dateien.holen(eintrag.item_id);
      if (datei) return `fassung: ${datei.fassung}\n\n${await dateien.lesen(datei.id)}`;
    }
    const { data, error } = await k.alsNutzer
      .from("library_topics").select("title, chapter, cards, body").eq("id", id).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw new Error(`Eine Themenseite „${id}“ gibt es nicht.`);
    return `„${data.title}“, Kapitel ${data.chapter} (nur zum Lesen)\nKarten: ${(data.cards ?? []).join(", ") || "keine"}\n\n${data.body ?? ""}`;
  },
};

const speichern: Werkzeug<Anmeldung> = {
  name: "bibliothek_thema_speichern",
  description:
    "Schreibt eine eigene Themenseite als Markdown-Datei in den Entwurfsordner der Wissensbibliothek, oder " +
    "überschreibt eine, die du selbst über Claude angelegt hast. Fremde Themen bleiben unberührt; in der " +
    "Bibliothek erscheint die Seite erst, wenn die Pflege sie einliest. Den Text vorher zeigen und " +
    "bestätigen lassen. Aufbau: Kopfdaten (YAML zwischen ---) mit id, darstellung, titel, kapitel, " +
    "freiwillig eltern, suchbegriffe, karten, tafeln; danach die Abschnitte „## Kurzantwort“, " +
    "„## Historischer Hintergrund“, „## Unsere Darstellung“, „## Quellen“, „## Offen“ (jeder darf fehlen). " +
    "Für Mitglieder schreiben (du, wir). Im Historischen Hintergrund nennt jeder Satz eine Karte, z. B. " +
    "(PI21-0042), oder endet mit „(Einordnung)“. Nichts erfinden.",
  inputSchema: {
    type: "object",
    properties: {
      id: { type: "string", description: "<Kürzel>-<name>, z. B. NAS15-ausruestung-tornister" },
      inhalt: { type: "string", description: "Die ganze Datei mit Kopfdaten" },
      fassung: { type: "string", description: "Beim Überschreiben: aus bibliothek_thema_lesen" },
    },
    required: ["id", "inhalt"],
  },
  annotations: { readOnlyHint: false, destructiveHint: false },
  async ausfuehren(e, k) {
    await nurLeser(k);
    const id = text(e, "id", 90);
    const { data: profil } = await k.alsNutzer.from("profiles").select("display_name").eq("id", k.user.id).maybeSingle();
    const datei = await themaSpeichern(id, text(e, "inhalt", 200_000), textOderNichts(e, "fassung", 200), {
      mitglied: { id: k.user.id, name: profil?.display_name ?? "Mitglied" },
      heute: berlinerDatum(new Date()),
      yaml: { parse, stringify },
      ablage: await ablage(k),
      eigentum: eigentum(k),
      async darstellung(kuerzel) {
        const { data, error } = await k.alsNutzer.from("library_presentations").select("chapters").eq("id", kuerzel).maybeSingle();
        if (error) throw new Error(error.message);
        return data as { chapters: { nr: number }[] | null } | null;
      },
      async vorhanden(thema) {
        const { data, error } = await k.admin.from("library_topics").select("id").eq("id", thema).maybeSingle();
        if (error) throw new Error(error.message);
        return Boolean(data);
      },
    });
    return `Gespeichert als Entwurf: ${id} (fassung: ${datei.fassung}). Sichtbar wird er, wenn die Pflege der ` +
      "Wissensbibliothek ihn mit „Entwürfe mit einlesen“ übernimmt.";
  },
};

export const BIBLIOTHEK = [suchen, uebersicht, lesen, speichern];
