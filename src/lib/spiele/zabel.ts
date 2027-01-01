import { NAME, WARTET, ZIEL, andere, mit, type Ausgang, type Brettspiel, type Farbe, type Lage, type Stein, type Zug } from "./typen";

const HAEUSER = 24;
const LETZTES_FELD = 19;

/** Wie weit ein Stein auf seinem Weg ist: 1 am Start, 24 am Ende. Dunkel läuft Hell entgegen. */
const weg = (farbe: Farbe, haus: number) => (farbe === "hell" ? haus : HAEUSER + 1 - haus);
const hausAuf = (farbe: Farbe, schritt: number) => String(weg(farbe, schritt));
const schrittVon = (s: Stein) => (s.ort === WARTET ? 0 : weg(s.farbe, Number(s.ort)));
const imSpiel = (steine: readonly Stein[], farbe: Farbe) => steine.filter((s) => s.farbe === farbe && s.ort !== ZIEL);

/** Setzt einen gezogenen Stein ans Ende, denn auf einem Haus liegt der letzte oben. */
const obenauf = (steine: Stein[], id: string) => [...steine.filter((s) => s.id !== id), ...steine.filter((s) => s.id === id)];

const stapel = (farbe: Farbe, haeuser: [haus: number, anzahl: number][]): Stein[] =>
  haeuser.flatMap(([haus, n]) => Array.from({ length: n }, () => String(haus))).map((ort, i) => ({ id: `${farbe}${i + 1}`, farbe, ort }));

const nachWurf = (lage: Lage, augen: number[]): Lage => ({ ...lage, wuerfel: augen, offen: augen.map((_, i) => i), geerbt: undefined, meldung: undefined });
const verfallen = (lage: Lage) => {
  const zahlen = (lage.offen ?? []).map((i) => lage.wuerfel![i]);
  return zahlen.length ? `${NAME[lage.dran]} kann die ${zahlen.join(" und die ")} nicht ziehen.` : undefined;
};
const fertig = (lage: Lage): Ausgang | null => {
  const sieger = (["hell", "dunkel"] as const).find((f) => !imSpiel(lage.steine, f).length);
  return sieger ? { sieger, grund: `${NAME[sieger]} hat alle Steine draußen.` } : null;
};
const ersteJeZahl = (lage: Lage) => (lage.offen ?? []).filter((i, n, alle) => alle.findIndex((j) => lage.wuerfel![j] === lage.wuerfel![i]) === n);

function alleZuege(lage: Lage): Zug[] {
  const eigene = imSpiel(lage.steine, lage.dran);
  const fremdAuf = (haus: string) => lage.steine.filter((s) => s.ort === haus && s.farbe !== lage.dran);
  const wartende = eigene.filter((s) => s.ort === WARTET);
  const hinterster = Math.min(...eigene.map(schrittVon));
  // Von den Steinen eines Hauses zieht immer der oberste.
  const beweglich = wartende.length ? wartende.slice(0, 1) : [...new Map(eigene.map((s) => [s.ort, s])).values()];
  return ersteJeZahl(lage).flatMap((i) => beweglich.flatMap((s): Zug[] => {
    const ziel = schrittVon(s) + lage.wuerfel![i];
    if (ziel > HAEUSER) {
      const darfHinaus = hinterster >= LETZTES_FELD && (ziel === HAEUSER + 1 || schrittVon(s) === hinterster);
      return darfHinaus ? [{ stein: s.id, nach: ZIEL, wuerfel: i }] : [];
    }
    const nach = hausAuf(lage.dran, ziel);
    const fremde = fremdAuf(nach);
    if (fremde.length > 1) return [];
    return [{ stein: s.id, nach, wuerfel: i, ...(fremde.length && { schlaegt: [fremde[0].id] }) }];
  }));
}

/** Gibt ab, wenn kein Würfel mehr zu ziehen ist. */
function weiterWennFertig(lage: Lage): Lage {
  if (fertig(lage) || alleZuege(lage).length) return lage;
  return { ...lage, dran: andere(lage.dran), wuerfel: null, offen: [], meldung: verfallen(lage) };
}

/** „Alle Steine“, die alte Form von Backgammon: zwei Würfel, kein doppelter Pasch. */
export const ALLE_STEINE: Brettspiel = {
  brett: "zabel",
  wuerfel: 2,
  tiefe: 2,
  anfang: () => ({
    steine: [...stapel("hell", [[1, 2], [12, 5], [17, 3], [19, 5]]), ...stapel("dunkel", [[24, 2], [13, 5], [8, 3], [6, 5]])],
    dran: "hell", wuerfel: null, offen: [], gesehen: {}, ruhig: 0,
  }),
  zuege: (lage) => (lage.wuerfel ? alleZuege(lage) : []),
  ziehe: (lage, zug) => weiterWennFertig({
    ...lage,
    steine: obenauf(mit(lage.steine, { [zug.stein]: { ort: zug.nach }, ...Object.fromEntries((zug.schlaegt ?? []).map((id) => [id, { ort: WARTET }])) }), zug.stein),
    offen: lage.offen?.filter((i) => i !== zug.wuerfel),
    meldung: undefined,
  }),
  wirf: (lage, augen) => weiterWennFertig(nachWurf(lage, augen)),
  ausgang: fertig,
  ansage: (lage) => {
    if (!lage.wuerfel) return `${NAME[lage.dran]} würfelt.`;
    return lage.steine.some((s) => s.farbe === lage.dran && s.ort === WARTET) ? `${NAME[lage.dran]} muss zuerst den geschlagenen Stein hereinbringen.` : `${NAME[lage.dran]} zieht.`;
  },
  wert: (lage, fuer) => {
    const stand = (farbe: Farbe) => {
      const steine = lage.steine.filter((s) => s.farbe === farbe);
      const weite = steine.reduce((n, s) => n + (s.ort === ZIEL ? HAEUSER + 4 : schrittVon(s)), 0);
      const allein = steine.filter((s) => s.ort !== ZIEL && s.ort !== WARTET && steine.filter((t) => t.ort === s.ort).length === 1);
      return weite - allein.reduce((n, s) => n + 2 + schrittVon(s) / 5, 0);
    };
    return stand(fuer) - stand(andere(fuer));
  },
};

/** Der obere Stein liegt nach dem Herunternehmen neben dem unteren; erst dann geht es ans Hinausnehmen. */
const DANEBEN = "+";

function dobletZuege(lage: Lage): Zug[] {
  const eigene = imSpiel(lage.steine, lage.dran);
  const gestapelt = eigene.filter((s) => !s.ort.endsWith(DANEBEN) && eigene.some((t) => t !== s && t.ort === s.ort));
  return ersteJeZahl(lage).flatMap((i): Zug[] => {
    const haus = hausAuf(lage.dran, lage.wuerfel![i]);
    if (gestapelt.length) {
      const oben = gestapelt.filter((s) => s.ort === haus).pop();
      return oben ? [{ stein: oben.id, nach: haus + DANEBEN, wuerfel: i }] : [];
    }
    const stein = eigene.filter((s) => s.ort === haus || s.ort === haus + DANEBEN).pop();
    return stein ? [{ stein: stein.id, nach: ZIEL, wuerfel: i }] : [];
  });
}

/** Was dem einen nichts nützt, darf der andere nehmen; danach wirft er selbst. */
function dobletWeiter(lage: Lage): Lage {
  if (fertig(lage) || dobletZuege(lage).length) return lage;
  const naechster = { ...lage, dran: andere(lage.dran) };
  const uebrig = lage.offen?.length && !lage.geerbt;
  if (uebrig && dobletZuege(naechster).length) return { ...naechster, geerbt: true, meldung: `${verfallen(lage)} ${NAME[naechster.dran]} darf.` };
  return { ...naechster, dran: lage.geerbt ? lage.dran : naechster.dran, wuerfel: null, offen: [], geerbt: undefined, meldung: lage.offen?.length ? verfallen(lage) : undefined };
}

/** „Doblet“: zwölf Steine in Paaren, erst herunter, dann hinaus. Jeder Würfel muss genau passen. */
export const DOBLET: Brettspiel = {
  brett: "zabel",
  wuerfel: 3,
  tiefe: 1,
  anfang: () => {
    const paare = (farbe: Farbe) => stapel(farbe, [1, 2, 3, 4, 5, 6].map((n): [number, number] => [Number(hausAuf(farbe, n)), 2]));
    return { steine: [...paare("hell"), ...paare("dunkel")], dran: "hell", wuerfel: null, offen: [], gesehen: {}, ruhig: 0 };
  },
  zuege: (lage) => (lage.wuerfel ? dobletZuege(lage) : []),
  ziehe: (lage, zug) => dobletWeiter({
    ...lage, steine: obenauf(mit(lage.steine, { [zug.stein]: { ort: zug.nach } }), zug.stein), offen: lage.offen?.filter((i) => i !== zug.wuerfel), meldung: undefined,
  }),
  wirf: (lage, augen) => dobletWeiter(nachWurf(lage, augen)),
  ausgang: fertig,
  ansage: (lage) => {
    if (!lage.wuerfel) return `${NAME[lage.dran]} würfelt.`;
    const [zug] = dobletZuege(lage);
    return `${NAME[lage.dran]} nimmt ${zug?.nach === ZIEL ? "Steine hinaus" : "obere Steine herunter"}.`;
  },
  wert: (lage, fuer) => imSpiel(lage.steine, andere(fuer)).length - imSpiel(lage.steine, fuer).length,
};
