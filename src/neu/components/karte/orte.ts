/** Abstand in Grad, bis zu dem gleichnamige Orte derselbe sind: rund acht Kilometer. */
const NAH = 0.1;

/**
 * Der Name ohne den Zusatz, den viele weglassen: „Flörsheim am Main“ und „Flörsheim“ meinen dasselbe.
 */
export function grundname(name: string): string {
  return name.replace(/\s*(\(.*\)|\b(am|an der|an dem|auf der|bei|im|in der|ob der|vor der|a\.)\s?\S.*)$/iu, "").trim() || name;
}

/**
 * Gehören zwei Wohnorte zusammen? Nur bei gleichem Grundnamen und dicht
 * beieinander – Frankfurt am Main bleibt von Frankfurt an der Oder getrennt.
 */
export function derselbeOrt(a: { name: string; lat: number; lng: number }, b: { name: string; lat: number; lng: number }): boolean {
  return grundname(a.name) === grundname(b.name) && Math.abs(a.lat - b.lat) < NAH && Math.abs(a.lng - b.lng) < NAH;
}

/** PLZ am Anfang eines Adressteils: deutsch, vierstellig oder niederländisch, auch mit Länderkürzel davor. */
const PLZ = /^(?:[A-Z]{1,2}-)?\d{4,5}(?:\s?[A-Z]{2}(?=\s))?\s+/u;

/**
 * Kürzt die Adresse einer Veranstaltung auf den Ort, im Ausland mit dem Land:
 * „Messe, Damaschkestraße 55, 34121 Kassel“ wird zu „Kassel“.
 *
 * @returns Der Ort; ohne erkennbare Postleitzahl die Angabe, wie sie ist.
 */
export function ortDerAdresse(adresse: string): string {
  const teile = adresse.split(",").map((t) => t.trim()).filter((t) => t && t !== "Deutschland");
  const stelle = teile.findIndex((t) => PLZ.test(t));
  return stelle < 0 ? adresse : [teile[stelle].replace(PLZ, ""), ...teile.slice(stelle + 1)].join(", ");
}
