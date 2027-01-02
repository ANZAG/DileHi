import { sitzungsmerker } from "@/lib/merker";

/** Was von einer Adresse zählt, um eine Stelle wiederzufinden; passt zu `Location` des Routers. */
export interface Ort {
  pathname: string;
  search: string;
  hash: string;
  /** Kennung des Eintrags im Verlauf; dieselbe Seite hat bei jedem Besuch eine andere. */
  key: string;
  state?: unknown;
}

/** Der Rückweg zum Lesen, fertig für einen Link. */
export interface Rueckweg {
  to: string;
  /** Der Eintrag im Verlauf, dessen Stelle gilt. */
  state: { lesestelle: string };
}

/** Ein Element, benannt durch den nächsten Abschnitt mit Kennung und seine Nummer darin. */
interface Platz {
  abschnitt: string | null;
  nr: number;
}

interface Stelle {
  pfad: string;
  hash: string;
  y: number;
  /** Der Absatz an der Lesezeile, und wie weit er vom oberen Rand entfernt war. */
  absatz: (Platz & { oben: number }) | null;
  /** Was aufgeklappt war. */
  offen: Platz[];
}

const BIBLIOTHEK = /^\/intern\/bibliothek(?!\/(?:werkstatt|pflege)(?:\/|$))(?:\/|$)/;
const BAND = /^\/intern\/bibliothek\/[A-Z][A-Z0-9]{1,9}\/?$/;
const THEMA = /^\/intern\/bibliothek\/thema\//;
const NACHSCHLAGEN = /^\/intern\/bibliothek\/(?:(?:thema|karte|tafel|quelle|seite|spiel)\/|[A-Z][A-Z0-9]{1,9}\/pruefliste)/;

const ABSAETZE = "p,h1,h2,h3,h4,li,figure,summary,tr";
/** So weit unter dem oberen Rand liest man; darüber liegt die Leiste. */
const LESEZEILE = 110;
/** So lange bleibt die Stelle fest, während darüber noch Bilder laden. */
const NACHHALTEN = 3000;
/** So lange darf die Seite brauchen, bis der Absatz da ist. */
const WARTEN = 15000;
const SELBST = ["wheel", "touchstart", "pointerdown", "keydown"] as const;

const pfadVon = (ort: Ort) => ort.pathname + ort.search;
const ansichtVon = (ort: Ort) => new URLSearchParams(ort.search).get("reiter");

/** Ob sich eine Seite merkt, wo man auf ihr war. */
export const merktStelle = (pathname: string) => BIBLIOTHEK.test(pathname);

/** Ob die Seite zum Lesen da ist: das aufgeschlagene Buch oder eine Themenseite. */
const zumLesen = (ort: Ort) => THEMA.test(ort.pathname) || (BAND.test(ort.pathname) && !ansichtVon(ort));

/** Ob zwei Orte verschiedene Seiten sind; die Ansichten eines Bandes unterscheidet nur `?reiter=`. */
export const andereSeite = (a: Ort, b: Ort) =>
  a.pathname !== b.pathname || (merktStelle(b.pathname) && ansichtVon(a) !== ansichtVon(b));

const stelleZu = (key: string) => sitzungsmerker.liesJson<Stelle>(`lesestelle-${key}`);

/**
 * Die gemerkte Stelle, an der eine Seite aufgehen soll: beim Zurückgehen und
 * Neuladen die eigene, über den Rückweg die, von der man kam.
 */
export function gemerkteStelle(ort: Ort, art: string): Stelle | null {
  if (!merktStelle(ort.pathname)) return null;
  const eigene = art === "POP" ? stelleZu(ort.key) : null;
  // Jede Adresse, die jemand frisch eintippt, hat denselben `key`; dann muss auch das Sprungziel passen.
  if (eigene?.pfad === pfadVon(ort) && (ort.key !== "default" || eigene.hash === ort.hash)) return eigene;
  const von = (ort.state as { lesestelle?: string } | null)?.lesestelle;
  const fremde = von ? stelleZu(von) : null;
  return fremde?.pfad === pfadVon(ort) ? fremde : null;
}

const wurzel = (): ParentNode => document.querySelector("main") ?? document.body;
const abschnittVon = (kennung: string | null) => (kennung ? document.getElementById(kennung) : wurzel());

function platzVon(element: Element, auswahl: string): Platz {
  const abschnitt = element.closest("section[id]");
  return { abschnitt: abschnitt?.id ?? null, nr: [...(abschnitt ?? wurzel()).querySelectorAll(auswahl)].indexOf(element) };
}

const elementAn = (platz: Platz, auswahl: string): Element | undefined =>
  abschnittVon(platz.abschnitt)?.querySelectorAll(auswahl)[platz.nr];

/** Der Absatz, der der Lesezeile am nächsten steht. */
function absatzAnDerLesezeile(): Stelle["absatz"] {
  const abschnitte = [...wurzel().querySelectorAll("section[id]")].filter((s) => {
    const { top, bottom } = s.getBoundingClientRect();
    return top <= LESEZEILE && bottom > LESEZEILE;
  });
  let naechster: { element: Element; oben: number } | null = null;
  for (const element of (abschnitte[abschnitte.length - 1] ?? wurzel()).querySelectorAll(ABSAETZE)) {
    const { top, height } = element.getBoundingClientRect();
    if (height && (!naechster || Math.abs(top - LESEZEILE) < Math.abs(naechster.oben - LESEZEILE))) naechster = { element, oben: top };
  }
  return naechster && { ...platzVon(naechster.element, ABSAETZE), oben: naechster.oben };
}

/** Merkt sich, wo man auf der Seite gerade ist. */
export function merkeStelle(ort: Ort) {
  // Beim Zurückgehen steht die alte Seite noch da, während der Verlauf schon weiter ist.
  if (((window.history.state as { key?: string } | null)?.key ?? "default") !== ort.key) return;
  const stelle: Stelle = {
    pfad: pfadVon(ort),
    hash: ort.hash,
    y: window.scrollY,
    absatz: absatzAnDerLesezeile(),
    offen: [...wurzel().querySelectorAll("details[open]")].map((d) => platzVon(d, "details")),
  };
  sitzungsmerker.setze(`lesestelle-${ort.key}`, JSON.stringify(stelle));
}

/**
 * Bringt die Seite an eine gemerkte Stelle und hält sie dort, bis alles
 * geladen ist oder jemand selbst rollt.
 *
 * @param fertig Läuft, sobald die Seite nicht mehr festgehalten wird.
 * @returns Beendet das Festhalten vorzeitig.
 */
export function halteStelle(stelle: Stelle, fertig: () => void): () => void {
  const zu = [...stelle.offen];
  let frist = setTimeout(ende, WARTEN);
  let gefunden = false;
  function springe() {
    for (const platz of [...zu]) {
      const klappe = elementAn(platz, "details");
      if (!(klappe instanceof HTMLDetailsElement)) continue;
      klappe.open = true;
      zu.splice(zu.indexOf(platz), 1);
    }
    window.scrollTo({ top: stelle.y, behavior: "instant" });
    const absatz = stelle.absatz && elementAn(stelle.absatz, ABSAETZE);
    if (!stelle.absatz || !absatz) return;
    window.scrollBy({ top: absatz.getBoundingClientRect().top - stelle.absatz.oben, behavior: "instant" });
    if (gefunden) return;
    gefunden = true;
    clearTimeout(frist);
    frist = setTimeout(ende, NACHHALTEN);
  }
  const beobachter = new ResizeObserver(springe);
  function ende() {
    beobachter.disconnect();
    clearTimeout(frist);
    SELBST.forEach((art) => window.removeEventListener(art, ende));
    fertig();
  }
  springe();
  beobachter.observe(document.body);
  SELBST.forEach((art) => window.addEventListener(art, ende, { passive: true }));
  return ende;
}

const hoerer = new Set<() => void>();

/** Meldet, wenn für einen Eintrag im Verlauf ein Rückweg dazukommt. */
export const rueckwegAbonnieren = (melde: () => void) => {
  hoerer.add(melde);
  return () => { hoerer.delete(melde); };
};

/** Der Rückweg eines Eintrags im Verlauf, als JSON. */
export const rueckwegZu = (key: string) => sitzungsmerker.lies(`rueckweg-${key}`);

const gelesenerRueckweg = (key: string | undefined) => (key ? sitzungsmerker.liesJson<Rueckweg>(`rueckweg-${key}`) : null);

/**
 * Hält bei jedem Schritt fest, wohin es von dort zurück zum Lesen geht. Über
 * mehrere Karten und Quellen hinweg bleibt es die Stelle im Buch.
 */
export function merkeRueckweg(vorher: Ort, jetzt: Ort) {
  const zurueckgekehrt = (jetzt.state as { lesestelle?: string } | null)?.lesestelle;
  let weg: Rueckweg | null = null;
  if (zurueckgekehrt) weg = gelesenerRueckweg(zurueckgekehrt);
  else if (NACHSCHLAGEN.test(jetzt.pathname)) {
    const vomLesen = zumLesen(vorher) && !(THEMA.test(vorher.pathname) && THEMA.test(jetzt.pathname));
    weg = vomLesen ? { to: pfadVon(vorher), state: { lesestelle: vorher.key } } : gelesenerRueckweg(vorher.key);
    if (weg?.to === pfadVon(jetzt)) weg = gelesenerRueckweg(weg.state.lesestelle);
  }
  if (!weg) return;
  sitzungsmerker.setze(`rueckweg-${jetzt.key}`, JSON.stringify(weg));
  hoerer.forEach((melde) => melde());
}
