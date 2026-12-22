/**
 * Frühere Auftritte eines Vereins (Baustein „Auftritte“) als strukturierte
 * Daten für Suchmaschinen und Sprachmodelle.
 *
 * Genutzt vom Baustein in der Anwendung und beim Bauen des Vorab-HTML
 * (scripts/vorabSeiten.mjs), damit beide dieselben Angaben machen. Deshalb
 * schlichtes JavaScript ohne Abhängigkeiten; die Typen stehen in
 * auftritte.d.mts.
 */

/** Höchstens so viele Veranstaltungen je Seite; mehr liest keine Suchmaschine. */
const HOECHSTENS = 60;

const text = (wert) => (typeof wert === "string" ? wert.trim() : "");

/**
 * Die Jahreszahlen in einer Angabe wie „2018, 2019 und seit 2025“.
 *
 * @returns Jede Jahreszahl einmal, aufsteigend.
 */
export function jahreIn(angabe) {
  const treffer = text(angabe).match(/\b(1[5-9]\d\d|2\d\d\d)\b/g) ?? [];
  return [...new Set(treffer)].sort();
}

/** Nur Webadressen werden zum Link auf den Veranstalter. */
export function veranstalterAdresse(ziel) {
  const z = text(ziel);
  // Steuer- und Leerzeichen zählen für Browser nicht zum Schema.
  return /^https?:\/\//i.test(z.replace(/[\u0000- ]/g, "")) ? z : undefined;
}

/**
 * Die Auftritte als schema.org/Event, eines je Jahr.
 *
 * Der Verein steht als Mitwirkender (`performer`), der Gastgeber als
 * Veranstalter (`organizer`) – so liest eine Suchmaschine, wer wen eingeladen
 * hat. Ohne Jahr oder ohne Ort entsteht kein Eintrag: Ein Event ohne Datum
 * oder Ort gilt als fehlerhaft.
 *
 * @param auftritte     Die Einträge des Bausteins.
 * @param verein        Name und Website des Vereins.
 * @param seitenAdresse Volle Adresse der Seite, auf der die Auftritte stehen.
 * @returns `undefined`, wenn kein Eintrag übrig bleibt.
 */
export function auftritteAlsDaten(auftritte, verein, seitenAdresse) {
  const name = text(verein?.org_name);
  const mitwirkend = name
    ? { "@type": "Organization", name, url: text(verein?.website_url) || undefined }
    : undefined;

  const eintraege = [];
  for (const a of Array.isArray(auftritte) ? auftritte : []) {
    const titel = text(a?.titel);
    const ort = text(a?.ort);
    if (!titel || !ort) continue;
    const gastgeber = text(a?.name)
      ? { "@type": "Organization", name: text(a.name), url: veranstalterAdresse(a?.ziel) }
      : undefined;
    for (const jahr of jahreIn(a?.jahre)) {
      eintraege.push({
        "@type": "Event",
        name: titel,
        startDate: jahr,
        description: text(a?.text) || undefined,
        eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
        location: { "@type": "Place", name: ort, address: ort },
        organizer: gastgeber,
        performer: mitwirkend,
        url: seitenAdresse || undefined,
      });
    }
  }

  if (eintraege.length === 0) return undefined;
  return { "@context": "https://schema.org", "@graph": eintraege.slice(0, HOECHSTENS) };
}

/** Vergleichsform für Titel und Orte: ohne Gross/klein und doppelte Leerzeichen. */
const schluessel = (wert) => text(wert).toLowerCase().replace(/\s+/g, " ");

/**
 * Termine aus dem Kalender als Auftritte: derselbe Titel an mehreren Daten
 * wird ein Eintrag mit allen Jahren. Ort und Veranstalter kommen vom jüngsten
 * Termin, der sie hat.
 *
 * @param termine Vergangene Termine, die als Auftritt gezeigt werden sollen.
 */
export function auftritteAusTerminen(termine) {
  const gruppen = new Map();
  const juengste = [...(Array.isArray(termine) ? termine : [])]
    .filter((t) => text(t?.title) && text(t?.start_date))
    .sort((a, b) => text(b.start_date).localeCompare(text(a.start_date)));
  for (const t of juengste) {
    const k = schluessel(t.title);
    const g = gruppen.get(k) ?? { titel: text(t.title), jahre: [], ort: "", name: "", ziel: "" };
    g.jahre.push(text(t.start_date).slice(0, 4));
    g.ort ||= text(t.location);
    g.name ||= text(t.veranstalter);
    g.ziel ||= text(t.veranstalter_url);
    gruppen.set(k, g);
  }
  return [...gruppen.values()].map((g) => ({ ...g, jahre: jahreIn(g.jahre.join(" ")).join(", ") }));
}

/**
 * Einträge aus dem Kalender und von Hand in einer Liste, neueste zuerst.
 *
 * Steht ein Auftritt in beiden – gleicher Titel oder gleicher Ort –, wird er
 * einer: Die Jahre kommen zusammen, was von Hand eingetragen ist, geht vor.
 * So lassen sich Jahre vor dem Kalender und ein Satz zum Auftritt von Hand
 * ergänzen. Der Ort zählt mit, weil ein übersetzter Titel nicht mehr zum
 * deutschen im Kalender passt.
 */
export function auftritteZusammenfuehren(kalender, hand) {
  const liste = (Array.isArray(kalender) ? kalender : []).map((a) => ({ ...a }));
  for (const h of Array.isArray(hand) ? hand : []) {
    if (!text(h?.titel)) continue;
    const gleich = liste.find((a) =>
      schluessel(a.titel) === schluessel(h.titel) || (text(h.ort) && schluessel(a.ort) === schluessel(h.ort)));
    if (!gleich) {
      liste.push({ ...h });
      continue;
    }
    for (const feld of ["titel", "ort", "name", "ziel", "text"]) {
      if (text(h[feld])) gleich[feld] = h[feld];
    }
    gleich.jahre = jahreIn(`${gleich.jahre ?? ""} ${h.jahre ?? ""}`).join(", ") || text(h.jahre) || gleich.jahre;
  }
  const neuestes = (a) => jahreIn(a.jahre).at(-1) ?? "";
  // Stabil sortiert: Bei gleichem Jahr bleibt die Reihenfolge von Kalender und Editor.
  return liste
    .map((a, i) => ({ a, i }))
    .sort((x, y) => neuestes(y.a).localeCompare(neuestes(x.a)) || x.i - y.i)
    .map(({ a }) => a);
}

/**
 * Die Seite mit den Kalender-Auftritten in jedem Auftritte-Baustein, der sie
 * zeigen soll – für das Vorab-HTML, damit es dieselbe Liste hat wie die
 * Anwendung.
 */
export function auftritteEinsetzen(daten, termine) {
  if (!Array.isArray(daten?.content)) return daten;
  const kalender = auftritteAusTerminen(termine);
  return {
    ...daten,
    content: daten.content.map((b) => {
      if (b?.type !== "Auftritte" || b?.props?.ausKalender === "nein") return b;
      return { ...b, props: { ...b.props, auftritte: auftritteZusammenfuehren(kalender, b.props?.auftritte) } };
    }),
  };
}

/**
 * Alle Einträge aus den Auftritte-Bausteinen einer Seite, in Seitenreihenfolge.
 *
 * @param daten Der Inhalt der Seite (`seite.content`).
 */
export function auftritteDerSeite(daten) {
  const bloecke = Array.isArray(daten?.content) ? daten.content : [];
  return bloecke
    .filter((b) => b?.type === "Auftritte" && Array.isArray(b?.props?.auftritte))
    .flatMap((b) => b.props.auftritte);
}
