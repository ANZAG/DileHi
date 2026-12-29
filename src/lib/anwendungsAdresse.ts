/** Wohin eine Verbindung führen darf: zu Claude oder auf den eigenen Rechner. */
const CLAUDE = ["claude.ai", "claude.com"];
const EIGENER_RECHNER = ["localhost", "127.0.0.1"];

/**
 * Darf sich die Anwendung hinter dieser Rücksprung-Adresse verbinden?
 *
 * Beim Anmeldedienst kann sich jeder mit beliebigem Namen als Anwendung
 * eintragen. Verlässlich ist nur, wohin er nach dem „Erlauben“ weiterleitet.
 */
export function istBekannteAnwendung(ruecksprung: string): boolean {
  try {
    const { protocol, hostname } = new URL(ruecksprung);
    return (protocol === "https:" && CLAUDE.includes(hostname)) || EIGENER_RECHNER.includes(hostname);
  } catch {
    return false;
  }
}
