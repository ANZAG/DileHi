// Wer ruft auf, und mit welchem Schlüssel wird gearbeitet?

/**
 * Trägt der Aufruf den Zugangsschlüssel einer Anwendung, die sich über OAuth
 * verbunden hat (etwa Claude), statt den einer Anmeldung in der Website?
 *
 * Die Unterschrift prüft erst der Anmeldedienst; hier werden nur die Angaben
 * gelesen. Was sich nicht lesen lässt, gilt als Anwendung.
 */
export function istAnwendungsSchluessel(authorization: string): boolean {
  const schluessel = authorization.trim().split(/\s+/).pop() ?? "";
  try {
    const angaben = schluessel.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return Boolean(JSON.parse(atob(angaben)).client_id);
  } catch {
    return true;
  }
}

/**
 * Vergleicht ein mitgeschicktes Geheimnis mit dem hinterlegten.
 *
 * Ohne hinterlegtes Geheimnis stimmt keines. Der Vergleich dauert immer gleich
 * lang, damit sich das Geheimnis nicht Zeichen für Zeichen erraten lässt.
 */
export function geheimnisStimmt(geschickt: unknown, hinterlegt: string | undefined): boolean {
  if (!hinterlegt || typeof geschickt !== "string") return false;
  const a = new TextEncoder().encode(geschickt);
  const b = new TextEncoder().encode(hinterlegt);
  let unterschied = a.length ^ b.length;
  for (let i = 0; i < b.length; i++) unterschied |= (a[i] ?? 0) ^ b[i];
  return unterschied === 0;
}
