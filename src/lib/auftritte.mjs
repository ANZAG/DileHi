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
