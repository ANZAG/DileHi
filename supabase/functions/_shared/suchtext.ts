/** Eine Seite einer Quelle und ihr gelesener Text für die Suche. */
export interface SeiteMitText { seite: number; text: string }

/** So viele Seiten schreibt eine Anfrage höchstens: Jede wird beim Schreiben für die Suche zerlegt, und nach 8 Sekunden bricht die Datenbank ab. */
const PAKET = 50;

/**
 * Schreibt Seiten in kleinen Paketen. Bricht die Datenbank eines ab, geht es
 * mit halb so grossen weiter: Wie lange ein Paket dauert, hängt an der
 * Textmenge und daran, was die Datenbank sonst gerade tut.
 *
 * @param schreiben Schreibt ein Paket und gibt den Fehler zurück, wenn es nicht ging.
 * @throws Den Fehler der Datenbank, wenn nicht einmal eine einzelne Seite geht.
 */
export async function inPaketen(seiten: SeiteMitText[], schreiben: (paket: SeiteMitText[]) => Promise<unknown>): Promise<void> {
  let groesse = PAKET;
  for (let i = 0; i < seiten.length;) {
    const paket = seiten.slice(i, i + groesse);
    const fehler = await schreiben(paket);
    if (!fehler) { i += paket.length; continue; }
    if (paket.length === 1) throw fehler;
    groesse = Math.ceil(paket.length / 2);
  }
}
