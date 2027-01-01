import { brettVon, type Brettart } from "./bretter";
import { HAND, NAME, WEG, andere, aufBrett, dreimal, gezaehlt, mit, type Ausgang, type Brettspiel, type Farbe, type Lage, type Stein, type Zug } from "./typen";

interface Muehlenregel {
  brett: Extract<Brettart, "muehle" | "muehle-klein">;
  steine: number;
  /** Eine Reihe gewinnt sofort, statt dass ein Stein genommen wird. */
  reiheGewinnt?: boolean;
  /** Auf diesen Punkt darf der erste Stein nicht. */
  nichtZuerst?: string;
  /** Gewürfelt wird, sobald alle Steine liegen; vier Würfe lassen einen Stein springen. Beim Setzen ist eine Reihe dann verboten. */
  mitWuerfeln?: boolean;
  tiefe: number;
}

/** Diese Würfe lassen einen Stein überall hin, wo er eine Reihe schließt. */
const SPRUNGWUERFE = ["4-5-6", "3-3-6", "2-2-5", "1-1-4"];
const springtDamit = (wurf: readonly number[] | null | undefined) => !!wurf && SPRUNGWUERFE.includes([...wurf].sort().join("-"));

const inHand = (steine: readonly Stein[], farbe: Farbe) => steine.filter((s) => s.farbe === farbe && s.ort === HAND);
const imSpiel = (steine: readonly Stein[], farbe: Farbe) => steine.filter((s) => s.farbe === farbe && s.ort !== WEG);

/** Mühle in ihren drei Fassungen: klein mit drei Steinen, groß mit neun, groß mit Würfeln. */
export function muehlespiel(regel: Muehlenregel): Brettspiel {
  const brett = brettVon(regel.brett);

  const reihenMit = (steine: readonly Stein[], punkt: string) => {
    const lage = aufBrett(steine);
    const farbe = lage.get(punkt)?.farbe;
    return brett.reihen.filter((r) => r.includes(punkt) && r.every((p) => lage.get(p)?.farbe === farbe)).length;
  };
  const schliesst = (lage: Lage, zug: Zug) => reihenMit(mit(lage.steine, { [zug.stein]: { ort: zug.nach } }), zug.nach);
  const setztNoch = (lage: Lage) => inHand(lage.steine, "hell").length + inHand(lage.steine, "dunkel").length > 0;

  function zugWege(lage: Lage): Zug[] {
    const besetzt = aufBrett(lage.steine);
    const frei = [...brett.punkte.keys()].filter((p) => !besetzt.has(p));
    const [naechster] = inHand(lage.steine, lage.dran);
    if (naechster) {
      const ersterZug = lage.steine.every((s) => s.ort === HAND);
      const erlaubt = frei.filter((p) => !(ersterZug && p === regel.nichtZuerst)).map((nach): Zug => ({ stein: naechster.id, nach }));
      // Bleibt nur noch ein Punkt, der eine Reihe schließt, muss der Stein trotzdem aufs Brett.
      const ohneReihe = regel.mitWuerfeln ? erlaubt.filter((z) => !schliesst(lage, z)) : erlaubt;
      return ohneReihe.length ? ohneReihe : erlaubt;
    }
    const eigene = imSpiel(lage.steine, lage.dran);
    const schritte = eigene.flatMap((s) => (brett.nachbarn.get(s.ort) ?? []).filter((p) => !besetzt.has(p)).map((nach): Zug => ({ stein: s.id, nach })));
    if (!springtDamit(lage.wuerfel)) return schritte;
    const spruenge = eigene.flatMap((s) => frei.map((nach): Zug => ({ stein: s.id, nach }))).filter((z) => schliesst(lage, z));
    return [...schritte, ...spruenge.filter((z) => !schritte.some((a) => a.stein === z.stein && a.nach === z.nach))];
  }

  const weiter = (lage: Lage): Lage => gezaehlt({ ...lage, dran: andere(lage.dran), nimmt: undefined, wuerfel: null, meldung: undefined });
  const wuerfeltJetzt = (lage: Lage) => !!regel.mitWuerfeln && !setztNoch(lage) && !lage.nimmt && !lage.wuerfel;

  function ausgang(lage: Lage): Ausgang | null {
    if (regel.reiheGewinnt) {
      const reihe = lage.steine.find((s) => brett.punkte.has(s.ort) && reihenMit(lage.steine, s.ort));
      if (reihe) return { sieger: reihe.farbe, grund: `${NAME[reihe.farbe]} hat drei in einer Reihe.` };
    }
    if (lage.nimmt) return null;
    const gegner = andere(lage.dran);
    if (!regel.reiheGewinnt && imSpiel(lage.steine, lage.dran).length < 3) return { sieger: gegner, grund: `${NAME[lage.dran]} hat nur noch zwei Steine.` };
    if (!zugWege({ ...lage, wuerfel: null }).length) return { sieger: gegner, grund: `${NAME[lage.dran]} kann keinen Stein mehr ziehen.` };
    return dreimal(lage) ? { sieger: null, grund: "Dreimal dieselbe Lage: unentschieden." } : null;
  }

  return {
    brett: regel.brett,
    wuerfel: regel.mitWuerfeln ? 3 : undefined,
    tiefe: regel.tiefe,
    anfang: () => ({
      steine: (["hell", "dunkel"] as const).flatMap((farbe) => Array.from({ length: regel.steine }, (_, i): Stein => ({ id: `${farbe}${i + 1}`, farbe, ort: HAND }))),
      dran: "hell", gesehen: {}, ruhig: 0,
    }),
    zuege: (lage) => {
      if (lage.nimmt) return lage.steine.filter((s) => s.farbe !== lage.dran && brett.punkte.has(s.ort)).map((s) => ({ stein: s.id, nach: WEG }));
      return wuerfeltJetzt(lage) ? [] : zugWege(lage);
    },
    ziehe: (lage, zug) => {
      const steine = mit(lage.steine, { [zug.stein]: { ort: zug.nach } });
      if (zug.nach === WEG) {
        const rest = (lage.nimmt ?? 1) - 1;
        const nochEiner = steine.some((s) => s.farbe !== lage.dran && brett.punkte.has(s.ort));
        return rest > 0 && nochEiner ? { ...lage, steine, nimmt: rest } : weiter({ ...lage, steine });
      }
      const reihen = regel.reiheGewinnt ? 0 : reihenMit(steine, zug.nach);
      const beute = steine.some((s) => s.farbe !== lage.dran && brett.punkte.has(s.ort));
      return reihen && beute ? { ...lage, steine, nimmt: reihen, meldung: undefined } : weiter({ ...lage, steine });
    },
    wirf: regel.mitWuerfeln
      ? (lage, augen) => ({ ...lage, wuerfel: augen, meldung: springtDamit(augen) ? "Ein besonderer Wurf: Ein Stein darf überall hin, wo er eine Reihe schließt." : undefined })
      : undefined,
    ausgang,
    ansage: (lage) => {
      const wer = NAME[lage.dran];
      if (lage.nimmt) return `${wer} hat eine Mühle und nimmt ${lage.nimmt > 1 ? "zwei Steine" : "einen Stein"} weg.`;
      const rest = inHand(lage.steine, lage.dran).length;
      if (rest) return `${wer} setzt einen Stein. Noch ${rest} in der Hand.`;
      return wuerfeltJetzt(lage) ? `${wer} würfelt.` : `${wer} zieht einen Stein zum nächsten freien Punkt.`;
    },
    wert: (lage, fuer) => {
      const gegner = andere(fuer);
      const besetzt = aufBrett(lage.steine);
      const beweglich = (farbe: Farbe) => lage.steine.reduce((n, s) => n + (s.farbe === farbe ? (brett.nachbarn.get(s.ort) ?? []).filter((p) => !besetzt.has(p)).length : 0), 0);
      const offen = (farbe: Farbe) => brett.reihen.filter((r) => r.filter((p) => besetzt.get(p)?.farbe === farbe).length === 2 && r.some((p) => !besetzt.has(p))).length;
      const nehmen = lage.nimmt ? (lage.dran === fuer ? 80 : -80) : 0;
      return nehmen + 100 * (imSpiel(lage.steine, fuer).length - imSpiel(lage.steine, gegner).length) + 12 * (offen(fuer) - offen(gegner)) + 2 * (beweglich(fuer) - beweglich(gegner));
    },
  };
}
