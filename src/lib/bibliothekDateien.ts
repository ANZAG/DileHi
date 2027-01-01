import { parse as yamlLesen } from "yaml";
import { KERNSATZ_HINWEIS, abschnitt, abschnitte, darstellungsText, hintergrundOhneBeleg, kennungenImText } from "@/lib/bibliothek";
import { DATENBLOECKE, genannteBilder, kapitelKennungen, kapitelMaengel, kapitelbloecke, type Kapiteltext } from "@/lib/bibliothekKapitel";
import { rechnerAbtrennen } from "@/lib/laengenmasse";
import { rechnerLesen } from "@/lib/laengenmasseLesen";

/**
 * Den Ordner der Wissensbibliothek lesen, so wie er in SharePoint liegt.
 *
 * Nur für die Pflegeseite und deshalb eine eigene Datei, sonst lüde jede
 * Bibliotheksseite den YAML-Leser mit. Standard: docs/wissensbibliothek-standard.md,
 * Abschnitt 3 und 4.
 */

export type Art = "darstellung" | "seite" | "quelle" | "bild" | "thema" | "karte" | "kapitel";

/**
 * Reihenfolge beim Einspielen: Karten verweisen auf Quellen, Tafeln und
 * Darstellungen, Themenseiten auf die Darstellung. Gegenseitige Verweise von
 * Karten und Themenseiten prüft erst die Warnliste.
 */
export const REIHENFOLGE: Art[] = ["darstellung", "seite", "quelle", "bild", "thema", "karte", "kapitel"];

/** Ordner mit Entwürfen von Themenseiten; nur auf ausdrücklichen Wunsch eingelesen. */
export const ENTWURFSORDNER = "_themen_entwurf";

export interface Eintrag {
  art: Art;
  datei: string;
  daten: Record<string, unknown>;
  text: string | null;
}

/** Trennt eine Markdown-Datei in Kopfdaten und Text. */
export function dateiLesen(inhalt: string): { daten: Record<string, unknown>; text: string | null } {
  const roh = inhalt.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  const m = roh.match(/^---\n([\s\S]*?)\n---[ \t]*(?:\n|$)([\s\S]*)$/);
  if (!m) throw new Error("Keine Kopfdaten (Block zwischen --- und ---) am Anfang der Datei.");
  const daten = yamlLesen(m[1]) as unknown;
  if (!daten || typeof daten !== "object" || Array.isArray(daten)) {
    throw new Error("Die Kopfdaten sind keine Liste von Feldern.");
  }
  const text = m[2].trim();
  return { daten: daten as Record<string, unknown>, text: text || null };
}

/**
 * Bestimmt die Art eines Eintrags nach seinem Ordner.
 *
 * @param pfad Relativ zum Bibliotheksordner (`karten/PI21/PI21-0001.md`) oder mit dessen Namen davor.
 * @returns `null` für alles, was nicht hineingehört (README, Arbeitsordner).
 */
export function artVon(pfad: string): Art | null {
  const teile = pfad.replace(/\\/g, "/").split("/").filter(Boolean);
  if (!teile.length || !/\.md$/i.test(teile[teile.length - 1])) return null;
  const ordner = teile.slice(0, -1);
  const i = ordner.findIndex((o) => ["darstellungen", "seiten", "quellen", "karten", "bilder", "themen", "kapitel"].includes(o));
  if (i < 0 || ordner.slice(i).some((o) => o.startsWith("_"))) return null;
  return ({
    darstellungen: "darstellung", seiten: "seite", quellen: "quelle", karten: "karte", bilder: "bild", themen: "thema", kapitel: "kapitel",
  } as const)[ordner[i] as "darstellungen"];
}

const MODELLENDUNG = /\.glb$/i;
const DATEIENDUNG = /\.(jpe?g|png|webp|gif|glb)$/i;

/** Ob ein Bildpfad auf ein 3D-Modell zeigt. */
export const istModell = (pfad: string) => MODELLENDUNG.test(pfad);

/** Ab hier dauert das Laden am Lagerplatz spürbar. */
const MODELL_HINWEIS_MB = 5;

/**
 * Wie ein Bild oder 3D-Modell in den Kopfdaten heisst: `bilder/becher-2018/s29.jpg` wird
 * `becher-2018/s29.jpg`. Was nicht unter bilder/<ordner>/ liegt, ergibt null.
 */
export function bildpfadVon(pfad: string): string | null {
  const teile = pfad.replace(/\\/g, "/").split("/").filter(Boolean);
  const i = teile.lastIndexOf("bilder");
  if (i < 0 || teile.length !== i + 3 || !DATEIENDUNG.test(teile[i + 2])) return null;
  if (teile[i + 1].startsWith("_")) return null;
  return `${teile[i + 1]}/${teile[i + 2]}`;
}

/** Eine Datei, wie die Edge Function `library-files` sie meldet. */
export interface OrdnerDatei {
  id: string;
  path: string;
  size: number;
  etag: string | null;
  modified: string | null;
  width: number | null;
  height: number | null;
  /** Nur bei Markdown. */
  text?: string;
  /** Warum der Inhalt einer Markdown-Datei fehlt. */
  fehler?: string;
}

/** Eine Zeile für library_images. */
export interface BildZeile {
  path: string;
  item_id: string;
  etag: string | null;
  size: number;
  width: number | null;
  height: number | null;
  modified_at: string | null;
}

export interface Meldung {
  datei: string;
  meldung: string;
}

/** Die Kennung eines Eintrags: `id`, bei Seiten ersatzweise `slug`. */
const kennungVon = (e: Eintrag) => String(e.daten.id ?? e.daten.slug ?? "");

/**
 * Sortiert den Ordnerinhalt zum Einspielen: Einträge in der richtigen
 * Reihenfolge, Bilder und 3D-Modelle als Zeilen für library_images, dazu was nicht lesbar ist.
 * Eine doppelte Kennung gilt als Fehler, sonst gewänne zufällig die zuletzt
 * gelesene Datei.
 */
export function ordnerLesen(dateien: OrdnerDatei[], { entwuerfe = false }: { entwuerfe?: boolean } = {}): {
  eintraege: Eintrag[];
  bilder: BildZeile[];
  fehler: Meldung[];
  uebergangen: number;
} {
  const eintraege: Eintrag[] = [];
  const bilder: BildZeile[] = [];
  const fehler: Meldung[] = [];
  let uebergangen = 0;

  for (const roh of dateien) {
    // Ohne `entwuerfe` bleibt der Entwurfsordner wie jeder _-Ordner draussen.
    const d = entwuerfe && roh.path.startsWith(`${ENTWURFSORDNER}/`)
      ? { ...roh, path: `themen/${roh.path.slice(ENTWURFSORDNER.length + 1)}` }
      : roh;
    const art = artVon(d.path);
    const bild = art ? null : bildpfadVon(d.path);
    if (art) {
      if (d.text == null) {
        fehler.push({ datei: d.path, meldung: `Inhalt nicht lesbar${d.fehler ? ` (${d.fehler})` : ""}. Bitte noch einmal einlesen.` });
        continue;
      }
      try {
        const { daten, text } = dateiLesen(d.text);
        eintraege.push({ art, datei: d.path, daten, text });
      } catch (e) {
        fehler.push({ datei: d.path, meldung: (e as Error).message });
      }
    } else if (bild) {
      bilder.push({
        path: bild, item_id: d.id, etag: d.etag, size: d.size, width: d.width, height: d.height, modified_at: d.modified,
      });
    } else {
      uebergangen++;
    }
  }

  const gesehen = new Map<string, string>();
  const eindeutig = eintraege.filter((e) => {
    const schluessel = `${e.art}:${kennungVon(e)}`;
    const frueher = gesehen.get(schluessel);
    if (frueher) {
      fehler.push({ datei: e.datei, meldung: `Dieselbe Kennung „${kennungVon(e)}“ steht schon in ${frueher}.` });
      return false;
    }
    gesehen.set(schluessel, e.datei);
    return true;
  });

  eindeutig.sort((a, b) => REIHENFOLGE.indexOf(a.art) - REIHENFOLGE.indexOf(b.art) || a.datei.localeCompare(b.datei));
  return { eintraege: eindeutig, bilder, fehler, uebergangen };
}

/**
 * Verzeichnet Bilder und 3D-Modelle: erst alle auf einmal, dann ordnerweise,
 * zuletzt einzeln. Die Datenbank lehnt eine ganze Anfrage ab, sobald ein Ordner
 * darin keine Quelle und damit keinen Rechtsstatus hat; die übrigen Ordner
 * sollen darunter nicht leiden.
 *
 * @param verzeichne Schreibt die Zeilen und wirft, wenn die Datenbank sie ablehnt.
 */
export async function bilderVerzeichnen(
  zeilen: BildZeile[],
  verzeichne: (zeilen: BildZeile[]) => Promise<void>,
): Promise<{ verzeichnet: number; fehler: Meldung[] }> {
  const fehler: Meldung[] = [];
  let verzeichnet = 0;
  const versuche = async (teil: BildZeile[]): Promise<unknown> => {
    try {
      await verzeichne(teil);
      verzeichnet += teil.length;
      return null;
    } catch (e) {
      return e;
    }
  };

  if (!zeilen.length || !await versuche(zeilen)) return { verzeichnet, fehler };

  const ordner = new Map<string, BildZeile[]>();
  for (const z of zeilen) {
    const name = z.path.split("/")[0];
    ordner.set(name, [...(ordner.get(name) ?? []), z]);
  }
  for (const teil of ordner.values()) {
    if (!await versuche(teil)) continue;
    for (const z of teil) {
      const grund = await versuche([z]);
      if (grund) fehler.push({ datei: `bilder/${z.path}`, meldung: (grund as Error).message });
    }
  }
  return { verzeichnet, fehler };
}

/**
 * Was in der Bibliothek steht, aber im Ordner nicht mehr. Entfernt wird es erst
 * auf Nachfrage – eine gerade nicht synchronisierte Datei soll keine Karte mitnehmen.
 */
export function nichtMehrImOrdner(
  eintraege: Eintrag[],
  bestand: Partial<Record<Art, string[]>>
): { art: Art; id: string }[] {
  const da = new Set(eintraege.map((e) => `${e.art}:${kennungVon(e)}`));
  return REIHENFOLGE.flatMap((art) =>
    (bestand[art] ?? []).filter((id) => !da.has(`${art}:${id}`)).map((id) => ({ art, id }))
  );
}

/** Was es in der Bibliothek schon gibt – zusammen mit dem Ordner der Massstab für Verweise. */
export interface Bestand {
  karten: string[];
  tafeln: string[];
  themen: string[];
  darstellungen: { id: string; levels: string[]; roles: { id: string }[] }[];
  /** Bildpfade im Ordner oder in der Bibliothek – für `bild` der Darstellung. */
  bilder?: string[];
  /** Die 3D-Modelle im Ordner – für `modelle` der Bildtafeln. */
  modelle?: Pick<BildZeile, "path" | "size">[];
}

const liste = (v: unknown): string[] =>
  Array.isArray(v) ? v.map((x) => String(x).trim()).filter(Boolean) : v == null || v === "" ? [] : [String(v).trim()];

interface Knoten { id?: unknown; ebene?: unknown; stufe?: unknown; belege?: unknown; kinder?: unknown }
const knotenListe = (v: unknown): Knoten[] => (Array.isArray(v) ? (v as Knoten[]) : []);

/** Die Pfade der 3D-Modelle, die eine Bildtafel in den Kopfdaten nennt. */
const modellpfade = ({ daten }: Eintrag): string[] =>
  (Array.isArray(daten.modelle) ? (daten.modelle as { datei?: unknown }[]) : [])
    .filter((m) => m?.datei)
    .map((m) => `${String(daten.darstellung ?? "")}/${String(m.datei)}`);

/**
 * Sammelt Verweise, die ins Leere zeigen, und Abweichungen vom Standard.
 *
 * Nur Warnungen, keine Fehler: Eine Themenseite darf auf eine Karte zeigen, die
 * erst noch geschrieben wird.
 */
export function warnungen(eintraege: Eintrag[], bestand: Bestand): Meldung[] {
  const ids = (art: Art) => eintraege.filter((e) => e.art === art).map(kennungVon);
  const karten = new Set([...bestand.karten, ...ids("karte")]);
  const tafeln = new Set([...bestand.tafeln, ...ids("bild")]);
  const themen = new Set([...bestand.themen, ...ids("thema")]);
  const darstellungen = new Map(bestand.darstellungen.map((d) => [d.id, { levels: d.levels, rollen: d.roles.map((r) => r.id) }]));
  const bilder = bestand.bilder ? new Set(bestand.bilder) : null;
  const imOrdner = bestand.modelle ? new Set(bestand.modelle.map((m) => m.path)) : null;
  const genannteModelle = new Set<string>();
  for (const e of eintraege.filter((x) => x.art === "darstellung")) {
    darstellungen.set(kennungVon(e), {
      levels: liste(e.daten.ebenen),
      rollen: (Array.isArray(e.daten.rollen) ? e.daten.rollen : []).map((r: { id?: unknown }) => String(r?.id ?? "")),
    });
  }

  const meldungen: Meldung[] = [];
  const melden = (e: Eintrag, text: string) => meldungen.push({ datei: e.datei, meldung: text });
  const fehlend = (art: string, wo: string, alle: string[], bekannt: Set<string>, e: Eintrag) => {
    const weg = [...new Set(alle)].filter((id) => !bekannt.has(id));
    if (weg.length) melden(e, `${wo}: ${art} ${weg.join(", ")} gibt es nicht.`);
  };
  const rollenPruefen = (e: Eintrag) => {
    const d = darstellungen.get(String(e.daten.darstellung ?? ""));
    const weg = liste(e.daten.rollen).filter((r) => !d?.rollen.includes(r));
    if (weg.length) melden(e, `rollen: ${weg.join(", ")} steht nicht bei den Rollen der Darstellung.`);
  };
  const imText = (e: Eintrag) => {
    const funde = kennungenImText(e.text);
    fehlend("Karte", "Text", funde.karte, karten, e);
    fehlend("Tafel", "Text", funde.tafel, tafeln, e);
    fehlend("Themenseite", "Text", funde.thema, themen, e);
    for (const teil of rechnerAbtrennen(e.text ?? "")) {
      if (teil.art === "rechner") rechnerLesen(teil.inhalt).meldungen.forEach((m) => melden(e, `laengenrechner: ${m}`));
    }
  };
  const ohneBelegMelden = (e: Eintrag, wo: string, ohneBeleg: string[]) => {
    if (!ohneBeleg.length) return;
    const anfang = ohneBeleg[0].length > 70 ? `${ohneBeleg[0].slice(0, 70)} …` : ohneBeleg[0];
    melden(e, `${wo}: ${ohneBeleg.length} ${ohneBeleg.length === 1 ? "Satz" : "Sätze"} ohne Karte und ohne „(Einordnung)“, etwa „${anfang}“.`);
  };

  for (const e of eintraege) {
    if (e.art === "darstellung") {
      const bild = e.daten.bild == null ? "" : String(e.daten.bild).trim();
      if (bild && bilder && !bilder.has(bild)) melden(e, `bild: ${bild} liegt nicht im Ordner bilder/.`);
      imText(e);
      const { einleitungen, ausserhalb, fremde } = darstellungsText(e.text);
      if (ausserhalb.length) melden(e, `${ausserhalb.map((u) => `„## ${u}“`).join(", ")}: Kapitel gibt es nur von 1 bis 10; der Text erscheint nicht.`);
      if (fremde.length) melden(e, `Überschriften ausser „## Kapitel <nr>“: ${fremde.join(", ")}.`);
      for (const [nr, absaetze] of einleitungen) {
        const text = absaetze.filter((a) => a.art === "text").map((a) => a.text).join("\n\n");
        ohneBelegMelden(e, `Einleitung Kapitel ${nr}`, hintergrundOhneBeleg(text));
      }
    } else if (e.art === "thema") {
      const eltern = e.daten.eltern == null ? "" : String(e.daten.eltern).trim();
      if (eltern && !themen.has(eltern)) {
        melden(e, `eltern: Die Themenseite ${eltern} gibt es nicht; die Seite steht so lange oben im Kapitel.`);
      }
      fehlend("Karte", "karten", liste(e.daten.karten), karten, e);
      fehlend("Tafel", "tafeln", liste(e.daten.tafeln), tafeln, e);
      rollenPruefen(e);
      imText(e);
      if (!abschnitt(e.text, "Kurzantwort")) melden(e, "Ohne „## Kurzantwort“.");
      const fremde = abschnitte(e.text).filter((a) => a.titel && !a.name).map((a) => a.titel);
      if (fremde.length) melden(e, `Abschnitte ausserhalb des Standards: ${fremde.join(", ")}.`);
      ohneBelegMelden(e, "Historischer Hintergrund", hintergrundOhneBeleg(abschnitt(e.text, "Historischer Hintergrund")));
      const rahmen = Array.isArray(e.daten.rahmen) ? (e.daten.rahmen as { karten?: unknown; rollen?: unknown }[]) : [];
      fehlend("Karte", "rahmen.karten", rahmen.flatMap((z) => liste(z?.karten)), karten, e);
      const dRollen = darstellungen.get(String(e.daten.darstellung ?? ""))?.rollen ?? [];
      const fremdeRollen = [...new Set(rahmen.flatMap((z) => liste(z?.rollen)))].filter((r) => !dRollen.includes(r));
      if (fremdeRollen.length) melden(e, `rahmen.rollen: ${fremdeRollen.join(", ")} steht nicht bei den Rollen der Darstellung.`);

      const levels = darstellungen.get(String(e.daten.darstellung ?? ""))?.levels ?? [];
      const belege: string[] = [];
      const besuchen = (knoten: Knoten[]) => {
        for (const k of knoten) {
          belege.push(...liste(k.belege));
          if (k.ebene != null && levels.length && !levels.includes(String(k.ebene))) {
            melden(e, `baum ${String(k.id ?? "?")}: Ebene „${String(k.ebene)}“ steht nicht im Vokabular.`);
          }
          if (k.stufe != null && !["Q", "F", "A", "offen"].includes(String(k.stufe))) {
            melden(e, `baum ${String(k.id ?? "?")}: stufe „${String(k.stufe)}“ ist nicht Q, F, A oder offen.`);
          }
          besuchen(knotenListe(k.kinder));
        }
      };
      besuchen(knotenListe(e.daten.baum));
      fehlend("Karte", "baum.belege", belege, karten, e);
    } else if (e.art === "karte") {
      fehlend("Themenseite", "thema", liste(e.daten.thema), themen, e);
      const kernsatz = String(e.daten.kernsatz ?? "");
      if (kernsatz.length > KERNSATZ_HINWEIS) {
        melden(e, `Kernsatz mit ${kernsatz.length} Zeichen – eine Aussage je Karte, Faustregel 120–180.`);
      }
      rollenPruefen(e);
      imText(e);
    } else if (e.art === "bild") {
      const zeigt = Array.isArray(e.daten.zeigt) ? (e.daten.zeigt as { thema?: unknown }[]) : [];
      fehlend("Themenseite", "zeigt.thema", zeigt.map((z) => String(z?.thema ?? "")).filter(Boolean), themen, e);
      for (const pfad of modellpfade(e)) {
        genannteModelle.add(pfad);
        if (imOrdner && !imOrdner.has(pfad)) melden(e, `modelle: ${pfad} liegt nicht im Ordner bilder/.`);
      }
    } else if (e.art === "kapitel") {
      const data = e.daten as Kapiteltext["data"];
      const bloecke = kapitelbloecke(e.text);
      const genannt = genannteBilder(bloecke, data);
      genannt.pfade.filter(istModell).forEach((pfad) => genannteModelle.add(pfad));
      const weg = genannt.pfade.filter((p) => (istModell(p) ? imOrdner && !imOrdner.has(p) : bilder && !bilder.has(p)));
      if (weg.length) melden(e, `${weg.join(", ")}: liegt nicht im Ordner bilder/.`);
      kapitelMaengel(bloecke, data).forEach((m) => melden(e, m));
      const funde = kapitelKennungen(e.text, Object.fromEntries(DATENBLOECKE.map((name) => [name, data[name]])));
      fehlend("Karte", "Text", funde.karte, karten, e);
      fehlend("Tafel", "Text", funde.tafel, tafeln, e);
      fehlend("Themenseite", "Text", funde.thema, themen, e);
    }
  }
  // Ein Hinweis je Ordner: Ein neuer Band bringt schnell hundert Modelle mit,
  // und einzeln verdeckten sie die übrigen Hinweise.
  const ohneTafel = new Map<string, string[]>();
  for (const { path } of bestand.modelle ?? []) {
    if (genannteModelle.has(path)) continue;
    const [ordner, name] = path.split("/");
    ohneTafel.set(ordner, [...(ohneTafel.get(ordner) ?? []), name]);
  }
  for (const [ordner, namen] of ohneTafel) {
    const [anfang, ende] = namen.length === 1
      ? ["Ein 3D-Modell steht", "ist"]
      : [`${namen.length} 3D-Modelle stehen`, "sind"];
    meldungen.push({
      datei: `bilder/${ordner}/`,
      meldung: `${anfang} auf keiner Bildtafel unter „modelle“ und ${ende} deshalb nirgends zu sehen: ${namen.join(", ")}.`,
    });
  }
  for (const { path, size } of bestand.modelle ?? []) {
    const datei = `bilder/${path}`;
    const mb = size / 1_000_000;
    if (mb > MODELL_HINWEIS_MB) {
      meldungen.push({ datei, meldung: `Das 3D-Modell hat ${mb.toFixed(1).replace(".", ",")} MB; unter ${MODELL_HINWEIS_MB} MB lädt es auch unterwegs.` });
    }
  }
  return meldungen;
}
