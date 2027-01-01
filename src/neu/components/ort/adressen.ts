/** Ein Ort, wie ihn das Feld „Ort“ vorschlägt. */
export interface Vorschlag { name: string; adresse: string }

type Merkmal = {
  properties: { name?: string; street?: string; housenumber?: string; postcode?: string; city?: string; country?: string };
};

/** Was nach dem Auswählen im Feld steht: eine Zeile, die auch die Mitgliederkarte wiederfindet. */
export const alsText = (v: Vorschlag) => [v.name, v.adresse].filter(Boolean).join(", ");

/** Baut aus einer Antwort von Photon (OpenStreetMap) lesbare Vorschläge. Das Land steht nur dabei, wenn es nicht Deutschland ist. */
export function liesAntwort(merkmale: Merkmal[]): Vorschlag[] {
  return merkmale.map(({ properties: p }) => {
    const strasse = [p.street, p.housenumber].filter(Boolean).join(" ");
    const ort = [p.postcode, p.city].filter(Boolean).join(" ");
    const name = p.name || strasse || ort;
    const adresse = [strasse, ort, p.country === "Deutschland" ? "" : p.country].filter((t) => t && t !== name).join(", ");
    return { name, adresse };
  });
}

const schlicht = (t: string) => t.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

/** Passen alle getippten Wörter, in beliebiger Reihenfolge und ohne Rücksicht auf Akzente? */
export const passt = (text: string, eingabe: string) => schlicht(eingabe).split(/[\s,]+/).filter(Boolean).every((w) => schlicht(text).includes(w));

const PHOTON = "https://photon.komoot.io/api/";
const HOECHSTENS = 4;
/** Treffer in der Nähe des Vereins stehen vorn, ferne bleiben möglich. */
const UMKREIS = { lat: "50.1", lon: "8.2" };

/**
 * Sucht Adressen zur bisherigen Eingabe. Gefragt wird Photon und nicht wie
 * sonst Nominatim: Nominatim untersagt Anfragen während des Tippens.
 *
 * @throws wenn der Dienst nicht erreichbar ist oder ablehnt.
 */
export async function sucheAdressen(eingabe: string, signal?: AbortSignal): Promise<Vorschlag[]> {
  const parameter = new URLSearchParams({ q: eingabe, lang: "de", limit: String(HOECHSTENS), ...UMKREIS });
  const antwort = await fetch(`${PHOTON}?${parameter}`, { signal });
  if (!antwort.ok) throw new Error(`Photon antwortet mit ${antwort.status}`);
  const { features } = (await antwort.json()) as { features?: Merkmal[] };
  return liesAntwort(features ?? []);
}
