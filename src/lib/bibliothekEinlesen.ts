import { inStuecken } from "@/lib/alleZeilen";
import type { Eintrag, Meldung, OrdnerDatei } from "@/lib/bibliothekDateien";

const pause = (ms: number) => new Promise<void>((fertig) => setTimeout(fertig, ms));

/** Wie weit ein Schritt ist, für die Anzeige. */
export type Fortschritt = (fertig: number, gesamt: number) => void;

/**
 * Wiederholt eine Anfrage, die ohne Schaden mehrmals laufen darf. Ein Handy
 * hält die Seite bei gesperrtem Bildschirm an; die Anfrage, die gerade lief,
 * scheitert dann, die nächste gelingt.
 */
async function nochmal<T>(anfrage: () => Promise<T>, warte: typeof pause, versuche = 3): Promise<T> {
  for (let versuch = 1; ; versuch++) {
    try {
      return await anfrage();
    } catch (e) {
      if (versuch >= versuche) throw e;
      await warte(versuch * 2000);
    }
  }
}

/** Antwort von `library-files` auf `scan`: alle Dateien, oder wie viele Texte noch zu laden sind. */
export type Scan = { files: OrdnerDatei[] } | { offen: number; gesamt: number };

/** Nach so vielen Runden ohne neuen Text gilt, was da ist. */
const RUNDEN_OHNE_FORTSCHRITT = 3;

/**
 * Liest den Ordner in kurzen Runden, bis alle Texte da sind. Der Server merkt
 * sich, was er geladen hat; nach einem Abbruch geht es dort weiter.
 *
 * @param scan Eine Runde; mit `teilweise: false` gibt sie alles heraus, auch wenn Texte fehlen.
 */
export async function ordnerHolen(
  scan: (teilweise: boolean) => Promise<Scan>,
  melde: Fortschritt,
  warte = pause,
): Promise<OrdnerDatei[]> {
  let offen = Infinity;
  let stillstand = 0;
  for (;;) {
    const antwort = await nochmal(() => scan(stillstand < RUNDEN_OHNE_FORTSCHRITT), warte);
    if ("files" in antwort) return antwort.files;
    melde(antwort.gesamt - antwort.offen, antwort.gesamt);
    stillstand = antwort.offen < offen ? 0 : stillstand + 1;
    offen = antwort.offen;
    if (stillstand) await warte(stillstand * 5000);
  }
}

/** So viele Einträge gehen in eine Anfrage; die Datenbank bricht nach wenigen Sekunden ab. */
const EINTRAEGE_JE_ANFRAGE = 50;

/**
 * Spielt die Einträge in ihrer Reihenfolge ein.
 *
 * @param spieleEin Nimmt ein Stück entgegen und gibt die abgelehnten Einträge zurück.
 */
export async function eintraegeEinspielen(
  eintraege: Eintrag[],
  spieleEin: (stueck: Eintrag[]) => Promise<Meldung[]>,
  melde: Fortschritt,
  warte = pause,
): Promise<{ eingespielt: number; fehler: Meldung[] }> {
  const fehler: Meldung[] = [];
  let fertig = 0;
  for (const stueck of inStuecken(eintraege, EINTRAEGE_JE_ANFRAGE)) {
    melde(fertig, eintraege.length);
    try {
      fehler.push(...await nochmal(() => spieleEin(stueck), warte));
    } catch (e) {
      fehler.push(...stueck.map(({ datei }) => ({ datei, meldung: (e as Error).message })));
    }
    fertig += stueck.length;
  }
  return { eingespielt: eintraege.length - fehler.length, fehler };
}

/** Ein abgelehnter Eintrag und die Dateien, die allein seinetwegen fehlen. */
export interface Ablehnung extends Meldung {
  folgen: string[];
}

const ABGELEHNT = /^(?:Quelle|Bildtafel) ([^\s:]+):/;
const VERMISST = /(?:Quelle|Bildtafel) „([^“]+)“ (?:steht nicht im Register|gibt es nicht)/;

/**
 * Ordnet abgelehnte Einträge nach ihrer Ursache. Wird eine Quelle abgelehnt,
 * lehnt die Datenbank auch alle Karten ab, die sie zitieren; zu beheben ist
 * aber nur die Quelle.
 */
export function nachUrsache(fehler: Meldung[]): Ablehnung[] {
  const ursachen = new Map<string, Ablehnung>();
  const eintraege = fehler.map((f) => ({ ...f, folgen: [] as string[] }));
  for (const e of eintraege) {
    const kennung = e.meldung.match(ABGELEHNT)?.[1];
    if (kennung) ursachen.set(kennung, e);
  }
  return eintraege.filter((e) => {
    const ursache = ursachen.get(e.meldung.match(VERMISST)?.[1] ?? "");
    if (!ursache || ursache === e) return true;
    ursache.folgen.push(e.datei);
    return false;
  }).sort((a, b) => b.folgen.length - a.folgen.length);
}
