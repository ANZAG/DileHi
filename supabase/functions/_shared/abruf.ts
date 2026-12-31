/** Längste Pause vor einem neuen Versuch. */
const LAENGSTE_PAUSE_MS = 20_000;

const pause = (ms: number) => new Promise<void>((fertig) => setTimeout(fertig, ms));

/** Lohnt ein neuer Versuch? Bei Überlast und Störungen ja, bei „nicht erlaubt“ oder „nicht da“ nein. */
const voruebergehend = (status: number) => status === 408 || status === 429 || status >= 500;

export interface Geduld {
  versuche?: number;
  /** Zeitpunkt in Millisekunden, nach dem kein neuer Versuch mehr beginnt. */
  bis?: number;
  /** Pause in Millisekunden; im Test ohne Wartezeit. */
  warte?: (ms: number) => Promise<void>;
}

/**
 * Wiederholt eine Anfrage an SharePoint. Bei vielen Abrufen kurz hintereinander
 * weist es einzelne ab und nennt in `Retry-After`, wie lange zu warten ist.
 *
 * @returns Die Antwort des letzten Versuchs, auch eine abgewiesene.
 * @throws Wenn beim letzten Versuch die Verbindung abreißt.
 */
export async function beharrlich(
  anfrage: () => Promise<Response>,
  { versuche = 5, bis = Infinity, warte = pause }: Geduld = {},
): Promise<Response> {
  for (let versuch = 1; ; versuch++) {
    let antwort: Response | null = null;
    let abgerissen: unknown;
    try {
      antwort = await anfrage();
    } catch (e) {
      abgerissen = e;
    }
    if (antwort && !voruebergehend(antwort.status)) return antwort;
    const sekunden = Number(antwort?.headers.get("Retry-After")) || 2 ** (versuch - 1);
    const dauer = Math.min(sekunden * 1000, LAENGSTE_PAUSE_MS);
    if (versuch >= versuche || Date.now() + dauer > bis) {
      if (antwort) return antwort;
      throw abgerissen;
    }
    await antwort?.body?.cancel();
    await warte(dauer);
  }
}

/**
 * Lädt einen Text aus SharePoint.
 *
 * @returns Den Text, oder in `fehler`, woran auch der letzte Versuch gescheitert ist.
 */
export async function textAbrufen(anfrage: () => Promise<Response>, geduld?: Geduld): Promise<{ text: string } | { fehler: string }> {
  try {
    const antwort = await beharrlich(anfrage, geduld);
    if (antwort.ok) return { text: await antwort.text() };
    await antwort.body?.cancel();
    return { fehler: `SharePoint antwortet mit ${antwort.status}` };
  } catch {
    return { fehler: "Die Verbindung zu SharePoint ist abgerissen" };
  }
}

/** Höchstens `n` gleichzeitig. */
export async function nebenlaeufig<T>(liste: T[], n: number, f: (x: T) => Promise<void>): Promise<void> {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, liste.length) }, async () => {
    while (i < liste.length) await f(liste[i++]);
  }));
}
