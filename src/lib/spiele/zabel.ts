import type { Brettart } from "./bretter";
import { HAND, JAHRESZEITEN, NAME, SEITEN, WARTET, WEG, ZIEL, andere, mit, naechster, spielerVon, type Ausgang, type Brettspiel, type Farbe, type Lage, type Stein, type Zug } from "./typen";

const SECHSER = 6;

/** Alle Häuser von einem bis zum anderen, auf- oder absteigend. */
export const haeuser = (von: number, bis: number): number[] => Array.from({ length: Math.abs(bis - von) + 1 }, (_, i) => von + Math.sign(bis - von) * i);

const AUF = haeuser(1, 24);
const AB = haeuser(24, 1);
const AB_DER_MITTE = [...haeuser(13, 24), ...haeuser(1, 12)];

const imSpiel = (steine: readonly Stein[], farbe: Farbe) => steine.filter((s) => s.farbe === farbe && s.ort !== ZIEL && s.ort !== WEG);
const draussen = (s: Stein) => s.ort === HAND || s.ort === WARTET;

/** Setzt einen gezogenen Stein ans Ende, denn auf einem Haus liegt der letzte oben. */
const obenauf = (steine: Stein[], id: string) => [...steine.filter((s) => s.id !== id), ...steine.filter((s) => s.id === id)];

type Stapel = readonly (readonly [haus: number | typeof HAND, anzahl: number])[];

/** Die Steine einer Farbe, aufgestellt nach Häusern. */
export const stapel = (farbe: Farbe, haeuser: Stapel): Stein[] =>
  haeuser.flatMap(([haus, n]) => Array.from({ length: n }, () => String(haus))).map((ort, i) => ({ id: `${farbe}${i + 1}`, farbe, ort }));

const nachWurf = (lage: Lage, augen: readonly number[]): Lage => ({ ...lage, wuerfel: augen, offen: augen.map((_, i) => i), geerbt: undefined, meldung: undefined });
const verfallen = (lage: Lage) => {
  const zahlen = (lage.offen ?? []).map((i) => lage.wuerfel![i]);
  return zahlen.length ? `${NAME[lage.dran]} kann die ${zahlen.join(" und die ")} nicht ziehen.` : undefined;
};
const fertig = (lage: Lage, farben: readonly Farbe[]): Ausgang | null => {
  const sieger = farben.find((f) => !imSpiel(lage.steine, f).length);
  return sieger ? { sieger, grund: `${NAME[sieger]} hat alle Steine draußen.` } : null;
};
const ersteJeZahl = (lage: Lage) => (lage.offen ?? []).filter((i, n, alle) => alle.findIndex((j) => lage.wuerfel![j] === lage.wuerfel![i]) === n);

/** Worin sich die Wurfzabelspiele unterscheiden. */
export interface Zabelregel {
  brett?: Brettart;
  farben?: readonly Farbe[];
  wuerfel: number;
  flaechen?: number;
  /** Diese Zahlen zählen zu jedem Wurf dazu. */
  dazu?: readonly number[];
  /** Der Weg jeder Farbe, Haus für Haus bis zum letzten vor dem Ziel. */
  bahn: Partial<Record<Farbe, readonly number[]>>;
  start: Partial<Record<Farbe, Stapel>>;
  /** So viele Häuser am Ende der Bahn bilden das Zielfeld; erst wenn alle Steine dort stehen, geht es hinaus. */
  zielfeld?: number;
  /** Ohne Schlagen sperrt schon ein einzelner fremder Stein das Haus. */
  ohneSchlagen?: boolean;
  /** Erst ab diesem Schritt dürfen zwei eigene Steine auf einem Haus stehen, außer dort, wo sie anfangs standen. */
  doppeltAb?: number;
  /** Ein geschlagener Stein kommt nie auf ein Haus mit eigenen Steinen herein. */
  nurAlleinHerein?: boolean;
  /** Erst wenn alle Steine im Brett sind, darf einer weiterziehen. */
  erstAlleHerein?: boolean;
  /** Ein geschlagener Stein kehrt beim nächsten Wurf ohne Würfel auf dieses Haus zurück. */
  heim?: Partial<Record<Farbe, number>>;
  /** Wer eine Zahl nicht ziehen kann, hat verloren. */
  haengenVerliert?: boolean;
  /** So viele andere dürfen der Reihe nach nutzen, was einer nicht ziehen kann. */
  weitergeben?: number;
  /** Lauter gleiche Würfel schenken noch einen Wurf. */
  paschNochmal?: boolean;
  /** Sechs gesperrte Häuser hintereinander und vier geschlagene Steine gewinnen. */
  sperreGewinnt?: boolean;
  /** Was der Sieger bekommt, steht hinter dem Ausgang. */
  lohn?: (sieger: Farbe) => string;
}

const SPERRE = { haeuser: 6, steine: 4 };
/** Erst nach so vielen Würfen ohne Zug lohnt die Frage, ob sich noch etwas bewegen lässt. */
const WUERFE_OHNE_ZUG = 2;

/** Ein Wurfzabelspiel: Steine laufen nach Würfeln über das Brett und werden hinausgewürfelt. */
export function zabelspiel(regel: Zabelregel): Brettspiel {
  const farben = spielerVon(regel);
  const flaechen = regel.flaechen ?? SECHSER;
  const stelle = Object.fromEntries(farben.map((f) => [f, new Map(regel.bahn[f]!.map((haus, i) => [String(haus), i + 1]))])) as Partial<Record<Farbe, Map<string, number>>>;
  const schrittVon = (s: Stein) => (draussen(s) ? 0 : stelle[s.farbe]!.get(s.ort)!);
  const startschritte = (farbe: Farbe) => regel.start[farbe]!.map(([haus]) => stelle[farbe]!.get(String(haus)));
  const zielAb = (farbe: Farbe) => regel.bahn[farbe]!.length - (regel.zielfeld ?? SECHSER);

  const zuege = (lage: Lage): Zug[] => {
    if (!lage.wuerfel) return [];
    const farbe = lage.dran;
    const bahn = regel.bahn[farbe]!;
    const eigene = imSpiel(lage.steine, farbe);
    const jeHaus = new Map<string, Stein[]>();
    for (const s of lage.steine) jeHaus.set(s.ort, [...(jeHaus.get(s.ort) ?? []), s]);
    const wartende = eigene.filter((s) => s.ort === WARTET);
    const ausHand = eigene.filter((s) => s.ort === HAND);
    const hinterster = Math.min(...eigene.map(schrittVon));
    // Von den Steinen eines Hauses zieht immer der oberste.
    const oberste = [...new Map(eigene.filter((s) => !draussen(s)).map((s) => [s.ort, s])).values()];
    const beweglich = wartende.length ? wartende.slice(0, 1) : [...ausHand.slice(0, 1), ...(regel.erstAlleHerein && ausHand.length ? [] : oberste)];
    return ersteJeZahl(lage).flatMap((i) => beweglich.flatMap((s): Zug[] => {
      const von = schrittVon(s);
      const ziel = von + lage.wuerfel![i];
      if (ziel > bahn.length) {
        const darfHinaus = hinterster > zielAb(farbe) && (ziel === bahn.length + 1 || von === hinterster);
        return darfHinaus ? [{ stein: s.id, nach: ZIEL, wuerfel: i }] : [];
      }
      const nach = String(bahn[ziel - 1]);
      const dort = jeHaus.get(nach) ?? [];
      const fremde = dort.filter((t) => t.farbe !== farbe);
      if (fremde.length > (regel.ohneSchlagen ? 0 : 1)) return [];
      if (dort.length > fremde.length) {
        if (s.ort === WARTET && regel.nurAlleinHerein) return [];
        if (ziel < (regel.doppeltAb ?? 1) && !startschritte(farbe).includes(ziel)) return [];
      }
      return [{ stein: s.id, nach, wuerfel: i, ...(fremde.length && { schlaegt: [fremde[0].id] }) }];
    }));
  };

  const stehtSperre = (steine: readonly Stein[], farbe: Farbe) => {
    let hintereinander = 0;
    return regel.bahn[farbe]!.some((haus) => {
      hintereinander = steine.filter((s) => s.farbe === farbe && s.ort === String(haus)).length > 1 ? hintereinander + 1 : 0;
      return hintereinander >= SPERRE.haeuser;
    });
  };
  const sitztFest = (lage: Lage, farbe: Farbe) => !zuege(nachWurf({ ...lage, dran: farbe }, haeuser(1, flaechen))).length;

  const ausgang = (lage: Lage): Ausgang | null => {
    if (lage.haengt) {
      const sieger = naechster(farben, lage.haengt);
      return { sieger, grund: `${verfallen(lage)} Wer hängen bleibt, verliert.` };
    }
    const gefangen = regel.sperreGewinnt ? farben.find((f) => (lage.gefangen?.[f] ?? 0) >= SPERRE.steine) : undefined;
    if (gefangen) return { sieger: gefangen, grund: `${NAME[gefangen]} hat ${SPERRE.haeuser} Häuser gesperrt und ${SPERRE.steine} Steine geschlagen.` };
    const ende = fertig(lage, farben);
    if (ende) return regel.lohn ? { ...ende, grund: `${ende.grund} ${regel.lohn(ende.sieger!)}` } : ende;
    const alleFest = !lage.wuerfel && lage.ruhig >= WUERFE_OHNE_ZUG && farben.every((f) => sitztFest(lage, f));
    return alleFest ? { sieger: null, grund: "Mit keiner Zahl kann noch jemand ziehen: unentschieden." } : null;
  };

  /** Gibt ab, wenn kein Würfel mehr zu ziehen ist, erst an den, der den Rest nutzen darf. */
  const weiter = (lage: Lage): Lage => {
    if (ausgang(lage) || zuege(lage).length) return lage;
    const uebrig = !!lage.offen?.length;
    if (uebrig && regel.haengenVerliert) return { ...lage, haengt: lage.dran };
    const werfer = lage.geerbt ?? lage.dran;
    if (uebrig) {
      let wer = lage.dran;
      for (let n = 1; n <= (regel.weitergeben ?? 0); n++) {
        wer = naechster(farben, wer);
        if (wer === werfer) break;
        const geschenkt = { ...lage, dran: wer, geerbt: werfer };
        if (zuege(geschenkt).length) return { ...geschenkt, meldung: `${verfallen(lage)} ${NAME[wer]} zieht dafür.` };
      }
    }
    const pasch = regel.paschNochmal && new Set(lage.wuerfel).size === 1;
    const meldung = [uebrig && verfallen(lage), pasch && `Ein Pasch: ${NAME[werfer]} würfelt noch einmal.`].filter(Boolean).join(" ");
    return { ...lage, dran: pasch ? werfer : naechster(farben, werfer), wuerfel: null, offen: [], geerbt: undefined, meldung: meldung || undefined };
  };

  /** Holt geschlagene Steine ohne Würfel zurück; ist ihr Haus gesperrt, bleibt `null`. */
  const heimgekehrt = (lage: Lage): Lage | null => {
    const wartende = lage.steine.filter((s) => s.farbe === lage.dran && s.ort === WARTET);
    const haus = regel.heim?.[lage.dran];
    if (!haus || !wartende.length) return lage;
    const fremde = lage.steine.filter((s) => s.ort === String(haus) && s.farbe !== lage.dran);
    if (fremde.length > 1) return null;
    return { ...lage, steine: mit(lage.steine, { ...Object.fromEntries(wartende.map((s) => [s.id, { ort: String(haus) }])), ...Object.fromEntries(fremde.map((s) => [s.id, { ort: WARTET }])) }) };
  };

  return {
    brett: regel.brett ?? "zabel",
    farben,
    wuerfel: regel.wuerfel,
    flaechen,
    tiefe: farben.length > 2 ? 1 : 2,
    anfang: () => ({ steine: farben.flatMap((f) => stapel(f, regel.start[f]!)), dran: farben[0], wuerfel: null, offen: [], gesehen: {}, ruhig: 0 }),
    zuege,
    ziehe: (lage, zug) => {
      const geschlagen = zug.schlaegt ?? [];
      const steine = obenauf(mit(lage.steine, { [zug.stein]: { ort: zug.nach }, ...Object.fromEntries(geschlagen.map((id) => [id, { ort: WARTET }])) }), zug.stein);
      const gefangen = regel.sperreGewinnt ? { ...lage.gefangen, [lage.dran]: stehtSperre(steine, lage.dran) ? (lage.gefangen?.[lage.dran] ?? 0) + geschlagen.length : 0 } : undefined;
      return weiter({ ...lage, steine, gefangen, ruhig: 0, offen: lage.offen?.filter((i) => i !== zug.wuerfel), meldung: undefined });
    },
    wirf: (lage, augen) => {
      const alle = [...augen, ...(regel.dazu ?? [])];
      const daheim = heimgekehrt(lage);
      const ruhig = lage.ruhig + 1;
      if (!daheim) return { ...lage, ruhig, dran: naechster(farben, lage.dran), wuerfel: null, offen: [], meldung: `Auf Haus ${regel.heim![lage.dran]} stehen zwei fremde Steine: ${NAME[lage.dran]} setzt aus.` };
      return weiter({ ...nachWurf(daheim, alle), ruhig });
    },
    ausgang,
    ansage: (lage) => {
      const wer = NAME[lage.dran];
      if (!lage.wuerfel) return `${wer} würfelt.`;
      const eigene = lage.steine.filter((s) => s.farbe === lage.dran);
      if (eigene.some((s) => s.ort === WARTET)) return `${wer} muss zuerst den geschlagenen Stein hereinbringen.`;
      if (eigene.some((s) => s.ort === HAND)) return regel.erstAlleHerein ? `${wer} bringt Steine herein.` : `${wer} bringt Steine herein oder zieht.`;
      return `${wer} zieht.`;
    },
    wert: (lage, fuer) => {
      const stand = (farbe: Farbe) => {
        const steine = lage.steine.filter((s) => s.farbe === farbe);
        const weite = steine.reduce((n, s) => n + (s.ort === ZIEL ? regel.bahn[farbe]!.length + 4 : schrittVon(s)), 0);
        if (regel.ohneSchlagen) return weite;
        const jeHaus = new Map<string, number>();
        for (const s of steine) jeHaus.set(s.ort, (jeHaus.get(s.ort) ?? 0) + 1);
        const allein = steine.filter((s) => s.ort !== ZIEL && !draussen(s) && jeHaus.get(s.ort) === 1);
        return weite - allein.reduce((n, s) => n + 2 + schrittVon(s) / 5, 0) + 12 * (lage.gefangen?.[farbe] ?? 0);
      };
      return stand(fuer) - Math.max(...farben.filter((f) => f !== fuer).map(stand));
    },
  };
}

const ENTGEGEN = { hell: AUF, dunkel: AB };
const GEMEINSAM = { hell: AUF, dunkel: AUF };
const beide = (start: Stapel) => ({ hell: start, dunkel: start });
/** Zwei eigene Steine auf einem Haus erst ab der Hälfte des Wegs. */
const AB_DER_HAELFTE = 13;
const ALLE_IN_DER_HAND = beide([[HAND, 15]]);

/** „Alle Steine“, die alte Form von Backgammon: zwei Würfel, kein doppelter Pasch. */
export const ALLE_STEINE = zabelspiel({
  wuerfel: 2, bahn: ENTGEGEN,
  start: { hell: [[1, 2], [12, 5], [17, 3], [19, 5]], dunkel: [[24, 2], [13, 5], [8, 3], [6, 5]] },
});

const VON_GANZ_HINTEN = { hell: [[1, 15]], dunkel: [[24, 15]] } as const;
export const LANGES_SPIEL = zabelspiel({ wuerfel: 3, bahn: ENTGEGEN, start: VON_GANZ_HINTEN, doppeltAb: AB_DER_HAELFTE });
export const KAISER = zabelspiel({ wuerfel: 3, bahn: ENTGEGEN, start: VON_GANZ_HINTEN, doppeltAb: AB_DER_HAELFTE, nurAlleinHerein: true, sperreGewinnt: true });
/** Der Kaiser auf zwei Feldern; von Haus 6 geht es gleich auf 19. */
export const HALBER_KAISER = zabelspiel({
  wuerfel: 2, bahn: { hell: [...haeuser(1, 6), ...haeuser(19, 24)], dunkel: [...haeuser(24, 19), ...haeuser(6, 1)] },
  start: VON_GANZ_HINTEN, doppeltAb: 7, nurAlleinHerein: true,
});

export const PUFF = zabelspiel({ wuerfel: 3, bahn: ENTGEGEN, start: ALLE_IN_DER_HAND, erstAlleHerein: true });
export const ANFANGSPAAR = zabelspiel({ wuerfel: 2, bahn: GEMEINSAM, start: ALLE_IN_DER_HAND, erstAlleHerein: true, paschNochmal: true });
export const HOEFISCHES_PUFF = zabelspiel({ wuerfel: 3, bahn: GEMEINSAM, start: ALLE_IN_DER_HAND, erstAlleHerein: true, paschNochmal: true, weitergeben: 1 });

/** Die Wege führen auseinander, geschlagen wird nie. */
export const FUENFZEHN_STEINE = zabelspiel({
  wuerfel: 3, bahn: { hell: AB, dunkel: AUF }, ohneSchlagen: true,
  start: {
    hell: [...haeuser(1, 7).map((h) => [h, 2] as const), [8, 1]],
    dunkel: [...haeuser(24, 18).map((h) => [h, 2] as const), [17, 1]],
  },
});
export const ZABEL_28 = zabelspiel({
  brett: "zabel-28", wuerfel: 3, flaechen: 7, zielfeld: 7, ohneSchlagen: true, bahn: { hell: haeuser(28, 1), dunkel: haeuser(1, 28) },
  start: {
    hell: [...haeuser(1, 8).map((h) => [h, 2] as const), [9, 1]],
    dunkel: [...haeuser(28, 21).map((h) => [h, 2] as const), [20, 1]],
  },
});

export const FALLAS = zabelspiel({ wuerfel: 3, bahn: ENTGEGEN, start: { hell: [[1, 2], [19, 13]], dunkel: [[24, 2], [6, 13]] }, haengenVerliert: true });

/** Beide stehen schon auf der Hälfte ihrer Bahn; nur wer geschlagen wird, muss ganz herum. */
export const SECHS_ZWEI_EINS = zabelspiel({
  wuerfel: 3, bahn: { hell: AB_DER_MITTE, dunkel: AB_DER_MITTE },
  start: { hell: [[6, 8], [2, 4], [1, 3]], dunkel: [[5, 5], [4, 5], [3, 5]] },
});

const KOPF_UND_FUENFTES = { hell: 5, dunkel: 6 };
export const KOPF = zabelspiel({ wuerfel: 3, bahn: GEMEINSAM, start: { hell: [[5, 15]], dunkel: [[6, 15]] }, heim: KOPF_UND_FUENFTES });
/** Jeder Wurf zählt noch eine Sechs dazu. */
export const KOPF_ZWEI_WUERFEL = zabelspiel({ wuerfel: 2, dazu: [6], bahn: GEMEINSAM, start: { hell: [[5, 14], [4, 1]], dunkel: [[6, 14], [19, 1]] }, heim: KOPF_UND_FUENFTES });

export const LAQUET = zabelspiel({
  wuerfel: 2, bahn: GEMEINSAM, ohneSchlagen: true, weitergeben: 1,
  start: { hell: [[12, 1], [19, 2], [20, 3], [21, 3], [22, 3], [23, 3]], dunkel: [[1, 1], [24, 14]] },
});

export const REENCONTRAT = zabelspiel({ wuerfel: 3, bahn: { hell: AB_DER_MITTE, dunkel: AUF }, start: ALLE_IN_DER_HAND, doppeltAb: AB_DER_HAELFTE });

const WELTRING = haeuser(1, 24);
const VIERTEL = 6;
const ab = (viertel: number) => Array.from({ length: 3 * VIERTEL }, (_, i) => WELTRING[(viertel * VIERTEL + i) % WELTRING.length]);

/** „Die Welt“: Wurfzabel zu viert auf einem runden Brett, jeder zieht in das Viertel gegenüber. */
export const dieWelt = (steine: number): Brettspiel => zabelspiel({
  brett: "welt", farben: JAHRESZEITEN, wuerfel: 3, erstAlleHerein: true, weitergeben: 2,
  bahn: { gruen: ab(0), rot: ab(1), schwarz: ab(2), weiss: ab(3) },
  start: { gruen: [[HAND, steine]], rot: [[HAND, steine]], schwarz: [[HAND, steine]], weiss: [[HAND, steine]] },
  lohn: (sieger) => `Den Einsatz zahlt, wer rechts sitzt: ${NAME[naechster(JAHRESZEITEN, sieger)]}.`,
});

/** Der obere Stein liegt nach dem Herunternehmen neben dem unteren; erst dann geht es ans Hinausnehmen. */
const DANEBEN = "+";
const dobletHaus = (farbe: Farbe, auge: number) => String(ENTGEGEN[farbe as "hell" | "dunkel"][auge - 1]);

function dobletZuege(lage: Lage): Zug[] {
  const eigene = imSpiel(lage.steine, lage.dran);
  const gestapelt = eigene.filter((s) => !s.ort.endsWith(DANEBEN) && eigene.some((t) => t !== s && t.ort === s.ort));
  return ersteJeZahl(lage).flatMap((i): Zug[] => {
    const haus = dobletHaus(lage.dran, lage.wuerfel![i]);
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
  if (fertig(lage, SEITEN) || dobletZuege(lage).length) return lage;
  const gegner = { ...lage, dran: andere(lage.dran) };
  const uebrig = lage.offen?.length && !lage.geerbt;
  if (uebrig && dobletZuege(gegner).length) return { ...gegner, geerbt: lage.dran, meldung: `${verfallen(lage)} ${NAME[gegner.dran]} darf.` };
  return { ...gegner, dran: andere(lage.geerbt ?? lage.dran), wuerfel: null, offen: [], geerbt: undefined, meldung: lage.offen?.length ? verfallen(lage) : undefined };
}

/** „Doblet“: zwölf Steine in Paaren, erst herunter, dann hinaus. Jeder Würfel muss genau passen. */
export const DOBLET: Brettspiel = {
  spanne: 7,
  brett: "zabel",
  wuerfel: 3,
  tiefe: 1,
  anfang: () => {
    const paare = (farbe: Farbe) => stapel(farbe, haeuser(1, SECHSER).map((n) => [Number(dobletHaus(farbe, n)), 2] as const));
    return { steine: [...paare("hell"), ...paare("dunkel")], dran: "hell", wuerfel: null, offen: [], gesehen: {}, ruhig: 0 };
  },
  zuege: (lage) => (lage.wuerfel ? dobletZuege(lage) : []),
  ziehe: (lage, zug) => dobletWeiter({
    ...lage, steine: obenauf(mit(lage.steine, { [zug.stein]: { ort: zug.nach } }), zug.stein), offen: lage.offen?.filter((i) => i !== zug.wuerfel), meldung: undefined,
  }),
  wirf: (lage, augen) => dobletWeiter(nachWurf(lage, augen)),
  ausgang: (lage) => fertig(lage, SEITEN),
  ansage: (lage) => {
    if (!lage.wuerfel) return `${NAME[lage.dran]} würfelt.`;
    const [zug] = dobletZuege(lage);
    return `${NAME[lage.dran]} nimmt ${zug?.nach === ZIEL ? "Steine hinaus" : "obere Steine herunter"}.`;
  },
  wert: (lage, fuer) => imSpiel(lage.steine, andere(fuer)).length - imSpiel(lage.steine, fuer).length,
};

/**
 * Die zwölf Hunde: Beide würfeln in dasselbe Feld und wollen Häuser doppelt besetzen.
 *
 * @param noetig So viele doppelte Häuser gewinnen; sind alle Häuser gesperrt, ohne dass es jemand geschafft hat, geht es wieder hinaus.
 */
export function zwoelfHunde(noetig: number): Brettspiel {
  const feld = haeuser(1, SECHSER).map(String);
  const auf = (steine: readonly Stein[], haus: string, farbe: Farbe) => steine.filter((s) => s.ort === haus && s.farbe === farbe);
  const doppelte = (steine: readonly Stein[], farbe: Farbe) => feld.filter((h) => auf(steine, h, farbe).length > 1).length;
  const raeumt = (steine: readonly Stein[]) => steine.some((s) => s.ort === ZIEL) || doppelte(steine, "hell") + doppelte(steine, "dunkel") === feld.length;
  const zuege = (lage: Lage): Zug[] => ersteJeZahl(lage).flatMap((i): Zug[] => {
    const haus = String(lage.wuerfel![i]);
    const eigene = auf(lage.steine, haus, lage.dran);
    if (raeumt(lage.steine)) return eigene.length ? [{ stein: eigene[eigene.length - 1].id, nach: ZIEL, wuerfel: i }] : [];
    const stein = lage.steine.find((s) => s.farbe === lage.dran && s.ort === HAND);
    const fremde = auf(lage.steine, haus, andere(lage.dran));
    return !stein || eigene.length > 1 || fremde.length > 1 ? [] : [{ stein: stein.id, nach: haus, wuerfel: i, ...(fremde.length && { schlaegt: [fremde[0].id] }) }];
  });
  const ausgang = (lage: Lage): Ausgang | null => {
    for (const farbe of SEITEN) {
      if (doppelte(lage.steine, farbe) >= noetig) return { sieger: farbe, grund: noetig === 1 ? `${NAME[farbe]} hat zuerst ein Haus doppelt.` : `${NAME[farbe]} hat alle sechs Häuser doppelt.` };
      if (raeumt(lage.steine) && !feld.some((h) => auf(lage.steine, h, farbe).length)) return { sieger: farbe, grund: `${NAME[farbe]} hat zuerst alle Steine wieder draußen.` };
    }
    return null;
  };
  const weiter = (lage: Lage): Lage => (ausgang(lage) || zuege(lage).length ? lage : { ...lage, dran: andere(lage.dran), wuerfel: null, offen: [], meldung: verfallen(lage) });
  return {
    brett: "zabel",
    wuerfel: 2,
    tiefe: 2,
    anfang: () => ({ steine: [...stapel("hell", [[HAND, 12]]), ...stapel("dunkel", [[HAND, 12]])], dran: "hell", wuerfel: null, offen: [], gesehen: {}, ruhig: 0 }),
    zuege: (lage) => (lage.wuerfel ? zuege(lage) : []),
    ziehe: (lage, zug) => weiter({
      ...lage,
      steine: obenauf(mit(lage.steine, { [zug.stein]: { ort: zug.nach }, ...Object.fromEntries((zug.schlaegt ?? []).map((id) => [id, { ort: HAND }])) }), zug.stein),
      offen: lage.offen?.filter((i) => i !== zug.wuerfel), meldung: undefined,
    }),
    wirf: (lage, augen) => weiter(nachWurf(lage, augen)),
    ausgang,
    ansage: (lage) => (!lage.wuerfel ? `${NAME[lage.dran]} würfelt.` : raeumt(lage.steine) ? `${NAME[lage.dran]} nimmt Steine hinaus.` : `${NAME[lage.dran]} setzt.`),
    wert: (lage, fuer) => {
      const stand = (farbe: Farbe) => (raeumt(lage.steine) ? -feld.reduce((n, h) => n + auf(lage.steine, h, farbe).length, 0) : 3 * doppelte(lage.steine, farbe) + feld.filter((h) => auf(lage.steine, h, farbe).length).length);
      return stand(fuer) - stand(andere(fuer));
    },
  };
}
