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
