/** Längste Pause vor einem neuen Versuch. */
const LAENGSTE_PAUSE_MS = 20_000;

const pause = (ms: number) => new Promise<void>((fertig) => setTimeout(fertig, ms));

/** Lohnt ein neuer Versuch? Bei Überlast und Störungen ja, bei „nicht erlaubt“ oder „nicht da“ nein. */
const voruebergehend = (status: number) => status === 408 || status === 429 || status >= 500;

/**
 * Lädt den Text zu einer Adresse. SharePoint weist bei vielen Abrufen kurz
 * hintereinander einzelne ab und nennt in `Retry-After`, wie lange zu warten ist.
 *
 * @param bis   Zeitpunkt in Millisekunden, nach dem kein neuer Versuch mehr beginnt.
 * @param warte Pause in Millisekunden; im Test ohne Wartezeit.
 * @returns Den Text, oder in `fehler`, woran auch der letzte Versuch gescheitert ist.
 */
export async function textAbrufen(
  adresse: string,
  { versuche = 5, bis = Infinity, warte = pause }: {
    versuche?: number;
    bis?: number;
    warte?: (ms: number) => Promise<void>;
  } = {},
): Promise<{ text: string } | { fehler: string }> {
  for (let versuch = 1; ; versuch++) {
    let fehler: string;
    let sekunden = 2 ** (versuch - 1);
    try {
      const antwort = await fetch(adresse);
      if (antwort.ok) return { text: await antwort.text() };
      await antwort.body?.cancel();
      fehler = `SharePoint antwortet mit ${antwort.status}`;
      if (!voruebergehend(antwort.status)) return { fehler };
      sekunden = Number(antwort.headers.get("Retry-After")) || sekunden;
    } catch {
      fehler = "Die Verbindung zu SharePoint ist abgerissen";
    }
    const dauer = Math.min(sekunden * 1000, LAENGSTE_PAUSE_MS);
    if (versuch >= versuche || Date.now() + dauer > bis) return { fehler };
    await warte(dauer);
  }
}
