import { SIEBENECK, SPHAEREN, TIERKREIS } from "./bretter";
import { NAME, PLANETEN, WEG, mit, naechster, type Ausgang, type Brettspiel, type Farbe, type Lage, type Stein, type Zug } from "./typen";

const marken = (lage: Lage, farbe: Farbe) => lage.marken?.[farbe] ?? 0;
const zahlwort = (n: number) => (n === 1 ? "eine Marke" : `${n} Marken`);

/** Einer gibt dem anderen Marken, höchstens so viele, wie er hat. */
const gib = (lage: Lage, von: Farbe, an: Farbe, anzahl: number): Lage => {
  const wirklich = Math.min(anzahl, marken(lage, von));
  return { ...lage, marken: { ...lage.marken, [von]: marken(lage, von) - wirklich, [an]: marken(lage, an) + wirklich } };
};

const startlage = (steine: Stein[], jeder: number): Lage => ({
  steine, dran: PLANETEN[0], wuerfel: null, gesehen: {}, ruhig: 0, runde: 1, marken: Object.fromEntries(PLANETEN.map((p) => [p, jeder])),
});

/** Gibt weiter und zählt die Runde, sobald alle einmal dran waren. */
function gibWeiter(lage: Lage): Lage {
  const dran = naechster(PLANETEN, lage.dran, lage.aus);
  const neueRunde = (PLANETEN as readonly Farbe[]).indexOf(dran) <= (PLANETEN as readonly Farbe[]).indexOf(lage.dran);
  return { ...lage, dran, wuerfel: null, runde: lage.runde! + (neueRunde ? 1 : 0) };
}

/** Wer nach der letzten Runde oder als Einziger die meisten Marken hat. */
function abrechnung(lage: Lage, runden: number): Ausgang | null {
  const dabei = PLANETEN.filter((p) => !lage.aus?.includes(p));
  if (dabei.length > 1 && lage.runde! <= runden) return null;
  const meiste = Math.max(...PLANETEN.map((p) => marken(lage, p)));
  const reichste = PLANETEN.filter((p) => marken(lage, p) === meiste);
  const warum = dabei.length > 1 ? `${runden} Runden sind um.` : `Nur noch ${NAME[dabei[0]]} ist im Spiel.`;
  return { sieger: reichste.length === 1 ? reichste[0] : null, grund: `${warum} ${reichste.map((p) => NAME[p]).join(" und ")} ${reichste.length > 1 ? "haben" : "hat"} die meisten Marken: ${meiste}.` };
}

const ansage = (runden: number) => (lage: Lage) => `Runde ${Math.min(lage.runde!, runden)} von ${runden}: ${NAME[lage.dran]} ${lage.wuerfel ? "zieht" : "würfelt"}.`;
const vorsprung = (lage: Lage, fuer: Farbe) => 7 * marken(lage, fuer) - PLANETEN.reduce((n, p) => n + marken(lage, p), 0);

const ZEICHEN = TIERKREIS.length;
/** Auf diesem Feld seines Kreises beginnt jeder Planet, im Zeichen, das ihm gehört. */
const STARTFELD: Partial<Record<Farbe, number>> = { saturn: 74, jupiter: 51, mars: 38, sonne: 19, venus: 5, merkur: 12, mond: 4 };
/** Was ein Abstand in Zeichen bringt oder kostet; was fehlt, zählt nicht. */
const ABSTAND: Record<number, number> = { 0: -12, 2: 2, 3: -3, 4: 3, 6: -6 };
const SPHAERENRUNDEN = 12;

const felderZu = (planet: Farbe) => SPHAEREN.felder[(PLANETEN as readonly Farbe[]).indexOf(planet)];
const zeichenVon = (s: Stein) => Math.floor(((Number(s.ort.split("-")[1]) - 1) * ZEICHEN) / felderZu(s.farbe));
/** Die Zeichen mit ihrem Artikel, so wie man in sie zieht. */
const INS_ZEICHEN = ["in den Widder", "in den Stier", "in die Zwillinge", "in den Krebs", "in den Löwen", "in die Jungfrau", "in die Waage", "in den Skorpion", "in den Schützen", "in den Steinbock", "in den Wassermann", "in die Fische"];

/** Zwischen zwei Zeichen liegen auf dem kürzeren Weg höchstens sechs. */
const zeichenabstand = (a: number, b: number) => Math.min(Math.abs(a - b), ZEICHEN - Math.abs(a - b));

/** Das Sphärenschach: Sieben Planeten ziehen auf ihren Kreisen, und der Abstand in Sternzeichen bringt oder kostet Marken. */
export const SPHAERENSCHACH: Brettspiel = {
  brett: "sphaeren",
  farben: PLANETEN,
  marken: "Marken",
  wuerfel: 1,
  flaechen: 7,
  tiefe: 1,
  anfang: () => startlage(PLANETEN.map((p): Stein => ({ id: p, farbe: p, ort: `${p}-${STARTFELD[p]}` })), 12),
  zuege: (lage) => {
    if (!lage.wuerfel) return [];
    const stein = lage.steine.find((s) => s.farbe === lage.dran)!;
    const feld = Number(stein.ort.split("-")[1]);
    return Array.from({ length: lage.wuerfel[0] }, (_, i): Zug => ({ stein: stein.id, nach: `${lage.dran}-${((feld + i) % felderZu(lage.dran)) + 1}`, wuerfel: 0 }));
  },
  ziehe: (lage, zug) => {
    const ich = lage.dran;
    const steine = mit(lage.steine, { [zug.stein]: { ort: zug.nach } });
    const zeichen = zeichenVon(steine.find((s) => s.id === zug.stein)!);
    let neu: Lage = { ...lage, steine, meldung: undefined };
    if (zeichen !== zeichenVon(lage.steine.find((s) => s.id === zug.stein)!)) {
      const andere = PLANETEN.filter((p) => p !== ich && !lage.aus?.includes(p)).map((p) => ({ p, zaehlt: ABSTAND[zeichenabstand(zeichen, zeichenVon(steine.find((s) => s.farbe === p)!))] ?? 0 }));
      for (const { p, zaehlt } of andere) if (zaehlt > 0) neu = gib(neu, p, ich, zaehlt);
      const bekommen = marken(neu, ich) - marken(lage, ich);
      for (const { p, zaehlt } of andere) if (zaehlt < 0) neu = gib(neu, ich, p, -zaehlt);
      const gezahlt = marken(lage, ich) + bekommen - marken(neu, ich);
      const aus = PLANETEN.filter((p) => !marken(neu, p));
      const scheiden = aus.filter((p) => !lage.aus?.includes(p));
      neu = {
        ...neu, aus, steine: mit(steine, Object.fromEntries(aus.map((p) => [p, { ort: WEG }]))),
        meldung: `${NAME[ich]} zieht ${INS_ZEICHEN[zeichen]}, bekommt ${zahlwort(bekommen)} und zahlt ${zahlwort(gezahlt)}.${scheiden.length ? ` ${scheiden.map((p) => NAME[p]).join(" und ")} ${scheiden.length > 1 ? "scheiden" : "scheidet"} aus.` : ""}`,
      };
    }
    return gibWeiter(neu);
  },
  wirf: (lage, augen) => ({ ...lage, wuerfel: augen, meldung: undefined }),
  ausgang: (lage) => abrechnung(lage, SPHAERENRUNDEN),
  ansage: ansage(SPHAERENRUNDEN),
  wert: vorsprung,
};

const HAEUSER = SIEBENECK.seiten * SIEBENECK.jeSeite;
const PLANETENRUNDEN = 15;
const STEINE = 7;

/** Zählt die Häuser ab und überspringt, was zwei fremde Steine sperren. */
function landet(lage: Lage, von: number, schritte: number): number {
  let haus = von;
  for (let offen = schritte; offen > 0;) {
    haus = (haus % HAEUSER) + 1;
    if (lage.steine.filter((s) => s.ort === String(haus) && s.farbe !== lage.dran).length < 2) offen--;
  }
  return haus;
}

/** Das Planeten-Wurfzabel: im Kreis um ein Siebeneck, und jeder geschlagene Stein kostet eine Marke. */
export const PLANETENZABEL: Brettspiel = {
  brett: "planeten",
  farben: PLANETEN,
  marken: "Marken",
  wuerfel: 1,
  flaechen: 7,
  tiefe: 1,
  anfang: () => startlage(PLANETEN.flatMap((p, seite) => Array.from({ length: STEINE }, (_, i): Stein => ({ id: `${p}${i + 1}`, farbe: p, ort: String(seite * SIEBENECK.jeSeite + 1) }))), STEINE),
  zuege: (lage) => {
    if (!lage.wuerfel) return [];
    const oberste = [...new Map(lage.steine.filter((s) => s.farbe === lage.dran && s.ort !== WEG).map((s) => [s.ort, s])).values()];
    return oberste.map((s): Zug => {
      const nach = String(landet(lage, Number(s.ort), lage.wuerfel![0]));
      const fremder = lage.steine.find((t) => t.ort === nach && t.farbe !== lage.dran);
      return { stein: s.id, nach, wuerfel: 0, ...(fremder && { schlaegt: [fremder.id] }) };
    });
  },
  ziehe: (lage, zug) => {
    const geschlagen = lage.steine.find((s) => s.id === zug.schlaegt?.[0]);
    const bewegt = mit(lage.steine, { [zug.stein]: { ort: zug.nach }, ...(geschlagen && { [geschlagen.id]: { ort: WEG } }) });
    const steine = [...bewegt.filter((s) => s.id !== zug.stein), ...bewegt.filter((s) => s.id === zug.stein)];
    const neu: Lage = { ...lage, steine, aus: PLANETEN.filter((p) => !steine.some((s) => s.farbe === p && s.ort !== WEG)), meldung: undefined };
    return gibWeiter(geschlagen ? { ...gib(neu, geschlagen.farbe, lage.dran, 1), meldung: `${NAME[lage.dran]} schlägt einen Stein von ${NAME[geschlagen.farbe]} und bekommt eine Marke.` } : neu);
  },
  wirf: (lage, augen) => ({ ...lage, wuerfel: augen, meldung: undefined }),
  ausgang: (lage) => abrechnung(lage, PLANETENRUNDEN),
  ansage: ansage(PLANETENRUNDEN),
  wert: (lage, fuer) => {
    const auf = new Map<string, number>();
    for (const s of lage.steine) if (s.farbe === fuer && s.ort !== WEG) auf.set(s.ort, (auf.get(s.ort) ?? 0) + 1);
    return vorsprung(lage, fuer) - [...auf.values()].filter((n) => n === 1).length;
  },
};
