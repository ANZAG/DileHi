import { spalteReihe } from "./bretter";
import { GANGARTEN } from "./gangarten";
import { WERTE, amBrett, angreifer, figurenzuege, stehtImSchach } from "./schach";
import { JAHRESZEITEN, NAME, WEG, mit, naechster, type Ausgang, type Brettspiel, type Farbe, type Figurenart, type Lage, type Stein, type Zug } from "./typen";

const GANG = GANGARTEN["schach-vier"];
const NUESSE = { jeder: 20, einsatz: 5 };
/** So viele Runden ohne Schlagen und ohne Bauernzug beenden das Spiel. */
const RUHIGE_RUNDEN = 25;

type Richtung = readonly [number, number];
/** In diese Richtung laufen die Bauern, die auf den Nächsten in der Runde zugehen. */
const ZUM_NAECHSTEN: Partial<Record<Farbe, Richtung>> = { gruen: [-1, 0], rot: [0, -1], schwarz: [1, 0], weiss: [0, 1] };
const ECKEN: Partial<Record<Farbe, [Figurenart, string, Richtung?][]>> = {
  gruen: [["König", "h8"], ["Turm", "g8"], ["Pferd", "h7"], ["Elefant", "g7"], ["Bauer", "f8", [-1, 0]], ["Bauer", "f7", [-1, 0]], ["Bauer", "g6", [0, -1]], ["Bauer", "h6", [0, -1]]],
  rot: [["König", "a8"], ["Turm", "a7"], ["Pferd", "b8"], ["Elefant", "b7"], ["Bauer", "c8", [1, 0]], ["Bauer", "c7", [1, 0]], ["Bauer", "a6", [0, -1]], ["Bauer", "b6", [0, -1]]],
  schwarz: [["König", "a1"], ["Turm", "b1"], ["Pferd", "a2"], ["Elefant", "b2"], ["Bauer", "c1", [1, 0]], ["Bauer", "c2", [1, 0]], ["Bauer", "a3", [0, 1]], ["Bauer", "b3", [0, 1]]],
  weiss: [["König", "h1"], ["Turm", "h2"], ["Pferd", "g1"], ["Elefant", "g2"], ["Bauer", "f1", [-1, 0]], ["Bauer", "f2", [-1, 0]], ["Bauer", "g3", [0, 1]], ["Bauer", "h3", [0, 1]]],
};
const aufstellung = (): Stein[] => JAHRESZEITEN.flatMap((farbe) => ECKEN[farbe]!.map(([art, ort, lauf], i): Stein => ({ id: `${farbe}${i + 1}`, farbe, art, ort, ...(lauf && { lauf }) })));

const nuesse = (lage: Lage, farbe: Farbe) => lage.marken?.[farbe] ?? 0;
const zahlwort = (n: number) => (n === 1 ? "eine Nuss" : `${n} Nüsse`);

/** Einer zahlt, was er hat; was der andere bekommt, zählt bei ihm als gewonnen. */
function zahle(lage: Lage, von: Farbe, an: Farbe, anzahl: number): Lage {
  const wirklich = Math.min(anzahl, nuesse(lage, von));
  return {
    ...lage,
    marken: { ...lage.marken, [von]: nuesse(lage, von) - wirklich, [an]: nuesse(lage, an) + wirklich },
    gewonnen: { ...lage.gewonnen, [an]: (lage.gewonnen?.[an] ?? 0) + wirklich },
  };
}

function ziehen(steine: readonly Stein[], zug: Zug): Stein[] {
  const stein = steine.find((s) => s.id === zug.stein)!;
  const [spalte, reihe] = spalteReihe(zug.nach);
  const amRand = !!stein.lauf && [spalte + stein.lauf[0], reihe + stein.lauf[1]].some((n) => n < 0 || n > 7);
  return mit(steine, {
    ...Object.fromEntries((zug.schlaegt ?? []).map((id) => [id, { ort: WEG }])),
    [zug.stein]: { ort: zug.nach, gezogen: true, ...(amRand && { art: "Berater" as const, lauf: undefined }) },
  });
}

const gemerkt = new WeakMap<Lage, Zug[]>();
/** Die erlaubten Züge; sie werden mehrmals gebraucht und deshalb nur einmal berechnet. */
function zuege(lage: Lage): Zug[] {
  const schon = gemerkt.get(lage) ?? berechne(lage);
  gemerkt.set(lage, schon);
  return schon;
}

function berechne(lage: Lage): Zug[] {
  const arten = new Map(lage.steine.map((s) => [s.id, s]));
  const beginnt = !lage.steine.some((s) => s.farbe === lage.dran && s.gezogen);
  const [ds, dr] = ZUM_NAECHSTEN[lage.dran]!;
  return figurenzuege(lage.steine, lage.dran, GANG, false).filter((z) => {
    const { lauf } = arten.get(z.stein)!;
    if (beginnt && !(lauf?.[0] === ds && lauf[1] === dr)) return false;
    return !z.schlaegt?.some((id) => arten.get(id)!.art === "König") && !stehtImSchach(ziehen(lage.steine, z), lage.dran, GANG);
  });
}

/** Nimmt eine matte Farbe vom Brett und rechnet ab: der Erste zahlt dem Sieger, der Zweite in die Mitte. */
function scheideAus(lage: Lage, farbe: Farbe, durch: Farbe): Lage {
  const eigene = amBrett(lage.steine, farbe);
  const aus = [...(lage.aus ?? []), farbe];
  const ohne = { ...lage, aus, ruhig: 0, steine: mit(lage.steine, Object.fromEntries(eigene.map((s) => [s.id, { ort: WEG }]))) };
  if (aus.length === 2) {
    const gibt = Math.min(nuesse(lage, farbe), (lage.gewonnen?.[farbe] ?? 0) + eigene.length);
    return { ...ohne, marken: { ...lage.marken, [farbe]: nuesse(lage, farbe) - gibt }, mitte: (lage.mitte ?? 0) + gibt, meldung: `${NAME[farbe]} ist matt und legt ${zahlwort(gibt)} in die Mitte.` };
  }
  const bezahlt = zahle(ohne, farbe, durch, eigene.length);
  if (aus.length < JAHRESZEITEN.length - 1) return { ...bezahlt, meldung: `${NAME[farbe]} ist matt und zahlt ${NAME[durch]} ${zahlwort(nuesse(lage, farbe) - nuesse(bezahlt, farbe))}.` };
  return { ...bezahlt, mitte: 0, marken: { ...bezahlt.marken, [durch]: nuesse(bezahlt, durch) + (lage.mitte ?? 0) }, meldung: undefined };
}

/** Gibt reihum weiter: Wer matt ist, scheidet aus, wer nur nicht ziehen kann, setzt aus. */
function reihum(lage: Lage): Lage {
  const zieher = lage.dran;
  let neu = { ...lage, dran: naechster(JAHRESZEITEN, zieher, lage.aus) };
  while (!ausgang(neu) && !zuege(neu).length) {
    const wer = neu.dran;
    const gegen = angreifer(neu.steine, wer, GANG);
    const weiter = gegen.length ? scheideAus(neu, wer, gegen.some((s) => s.farbe === zieher) ? zieher : gegen[0].farbe) : { ...neu, ruhig: neu.ruhig + 1, meldung: `${NAME[wer]} kann nicht ziehen und setzt aus.` };
    neu = { ...weiter, dran: naechster(JAHRESZEITEN, wer, weiter.aus) };
  }
  return neu;
}

function ausgang(lage: Lage): Ausgang | null {
  const dabei = JAHRESZEITEN.filter((f) => !lage.aus?.includes(f));
  if (dabei.length === 1) return { sieger: dabei[0], grund: `${NAME[dabei[0]]} steht als Letzter auf dem Brett und hat ${zahlwort(nuesse(lage, dabei[0]))}.` };
  if (lage.ruhig < RUHIGE_RUNDEN * dabei.length) return null;
  const meiste = Math.max(...dabei.map((f) => nuesse(lage, f)));
  const reichste = dabei.filter((f) => nuesse(lage, f) === meiste);
  return { sieger: reichste.length === 1 ? reichste[0] : null, grund: `${RUHIGE_RUNDEN} Runden lang ist nichts geschehen. ${reichste.map((f) => NAME[f]).join(" und ")} ${reichste.length > 1 ? "haben" : "hat"} die meisten Nüsse: ${meiste}.` };
}

/** Das Schach der vier Jahreszeiten: vier Farben, und jedes Schach kostet eine Nuss. */
export const JAHRESZEITENSCHACH: Brettspiel = {
  brett: "schach-vier",
  farben: JAHRESZEITEN,
  marken: "Nüsse",
  tiefe: 2,
  anfang: () => ({
    steine: aufstellung(), dran: JAHRESZEITEN[0], gesehen: {}, ruhig: 0, mitte: NUESSE.einsatz * JAHRESZEITEN.length,
    marken: Object.fromEntries(JAHRESZEITEN.map((f) => [f, NUESSE.jeder - NUESSE.einsatz])),
  }),
  zuege,
  ziehe: (lage, zug) => {
    const stein = lage.steine.find((s) => s.id === zug.stein)!;
    const geschlagen = lage.steine.filter((s) => zug.schlaegt?.includes(s.id));
    const steine = ziehen(lage.steine, zug);
    let neu: Lage = { ...lage, steine, ruhig: geschlagen.length || stein.lauf ? 0 : lage.ruhig + 1, meldung: undefined };
    const gezahlt: string[] = [];
    const kassiere = (von: Farbe, wofuer: string) => { neu = zahle(neu, von, lage.dran, 1); gezahlt.push(`${NAME[von]} zahlt eine Nuss ${wofuer}.`); };
    for (const s of geschlagen) kassiere(s.farbe, `für ${s.art === "Turm" || s.art === "Elefant" || s.art === "Bauer" || s.art === "Berater" ? "den" : "das"} ${s.art === "Elefant" ? "Elefanten" : s.art === "Bauer" ? "Bauern" : s.art}`);
    for (const f of JAHRESZEITEN) {
      if (f === lage.dran || neu.aus?.includes(f)) continue;
      const vorher = angreifer(lage.steine, f, GANG).some((s) => s.farbe === lage.dran);
      if (!vorher && angreifer(steine, f, GANG).some((s) => s.farbe === lage.dran)) kassiere(f, "fürs Schach");
    }
    const danach = reihum(neu);
    const meldung = [...gezahlt, danach.meldung].filter(Boolean).join(" ");
    return { ...danach, meldung: meldung || undefined };
  },
  ausgang,
  ansage: (lage) => {
    if (stehtImSchach(lage.steine, lage.dran, GANG)) return `${NAME[lage.dran]} steht im Schach.`;
    return lage.steine.some((s) => s.farbe === lage.dran && s.gezogen) ? `${NAME[lage.dran]} ist dran.` : `${NAME[lage.dran]} zieht zuerst einen Bauern auf ${NAME[naechster(JAHRESZEITEN, lage.dran)]} zu.`;
  },
  wert: (lage, fuer) => {
    const stand = (f: Farbe) => (lage.aus?.includes(f) ? -1500 : 0) + 25 * nuesse(lage, f) + amBrett(lage.steine, f).reduce((n, s) => n + WERTE[s.art!], 0);
    return 3 * stand(fuer) - JAHRESZEITEN.filter((f) => f !== fuer).reduce((n, f) => n + stand(f), 0);
  },
};
