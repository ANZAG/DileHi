import { brettVon, punktname, spalteReihe } from "./bretter";
import { NAME, WEG, andere, aufBrett, dreimal, gezaehlt, mit, type Ausgang, type Brettspiel, type Farbe, type Seite, type Lage, type Stein, type Zug } from "./typen";

const RUHE_BIS_REMIS = 50;
const JAEGER_VERLIEREN_MIT = 9;

const brett = brettVon("alquerque");
const punkteIn = (spalten: number[], reihe: number) => spalten.map((s) => punktname(s, reihe));
const ALLE = [0, 1, 2, 3, 4];

const aufgestellt = (orte: Record<Seite, string[]>): Lage => gezaehlt({
  steine: (["hell", "dunkel"] as const).flatMap((farbe) => orte[farbe].map((ort, i): Stein => ({ id: `${farbe}${i + 1}`, farbe, ort }))),
  dran: "hell", gesehen: {}, ruhig: 0,
});

/** Der Punkt hinter einem Nachbarn in gerader Linie, falls es dort einen gibt und die Linie weiterläuft. */
function dahinter(von: string, ueber: string): string | null {
  const [[s1, r1], [s2, r2]] = [spalteReihe(von), spalteReihe(ueber)];
  const ziel = punktname(2 * s2 - s1, 2 * r2 - r1);
  return brett.nachbarn.get(ueber)?.includes(ziel) ? ziel : null;
}

function spruenge(steine: readonly Stein[], stein: Stein): Zug[] {
  const lage = aufBrett(steine);
  return (brett.nachbarn.get(stein.ort) ?? []).flatMap((p) => {
    const fremd = lage.get(p);
    const nach = fremd && fremd.farbe !== stein.farbe ? dahinter(stein.ort, p) : null;
    return fremd && nach && !lage.has(nach) ? [{ stein: stein.id, nach, schlaegt: [fremd.id] }] : [];
  });
}

const schritte = (steine: readonly Stein[], stein: Stein): Zug[] => {
  const lage = aufBrett(steine);
  return (brett.nachbarn.get(stein.ort) ?? []).filter((p) => !lage.has(p)).map((nach) => ({ stein: stein.id, nach }));
};

const amBrett = (steine: readonly Stein[], farbe: Farbe) => steine.filter((s) => s.farbe === farbe && s.ort !== WEG);
const wechsel = (lage: Lage): Lage => gezaehlt({ ...lage, dran: andere(lage.dran), springt: undefined });

interface Sprungregel {
  aufstellung: Record<Seite, string[]>;
  /** Wer springen darf. */
  springt: readonly Farbe[];
  pflicht: boolean;
  tiefe: number;
  ausgang: (lage: Lage, zuege: Zug[]) => Ausgang | null;
  ansage: (lage: Lage, schlagen: boolean) => string;
  wert: (lage: Lage) => number;
}

/** Ein Spiel auf dem Alquerquebrett: Schritte entlang der Linien, Sprünge über fremde Steine. */
function sprungspiel(regel: Sprungregel): Brettspiel {
  const zuege = (lage: Lage): Zug[] => {
    const eigene = amBrett(lage.steine, lage.dran);
    if (lage.springt) return eigene.filter((s) => s.id === lage.springt).flatMap((s) => spruenge(lage.steine, s));
    const schlagen = regel.springt.includes(lage.dran) ? eigene.flatMap((s) => spruenge(lage.steine, s)) : [];
    return regel.pflicht && schlagen.length ? schlagen : [...schlagen, ...eigene.flatMap((s) => schritte(lage.steine, s))];
  };
  return {
    brett: "alquerque",
    tiefe: regel.tiefe,
    anfang: () => aufgestellt(regel.aufstellung),
    zuege,
    ziehe: (lage, zug) => {
      const steine = mit(lage.steine, { [zug.stein]: { ort: zug.nach }, ...Object.fromEntries((zug.schlaegt ?? []).map((id) => [id, { ort: WEG }])) });
      const neu = { ...lage, steine, ruhig: zug.schlaegt ? 0 : lage.ruhig + 1 };
      const springer = zug.schlaegt && steine.find((s) => s.id === zug.stein);
      return springer && spruenge(steine, springer).length ? { ...neu, springt: springer.id } : wechsel(neu);
    },
    aufhoeren: (lage) => (lage.springt ? wechsel(lage) : lage),
    ausgang: (lage) => (lage.springt ? null : regel.ausgang(lage, zuege(lage))),
    ansage: (lage) => (lage.springt ? `${NAME[lage.dran]} darf weiterspringen oder aufhören.` : regel.ansage(lage, zuege(lage).some((z) => z.schlaegt))),
    wert: (lage, fuer) => (fuer === "hell" ? 1 : -1) * regel.wert(lage),
  };
}

/** Alquerque mit zwölf Steinen: Schlagen ist Pflicht. */
export const ALQUERQUE = sprungspiel({
  aufstellung: {
    hell: [...punkteIn(ALLE, 0), ...punkteIn(ALLE, 1), ...punkteIn([3, 4], 2)],
    dunkel: [...punkteIn(ALLE, 4), ...punkteIn(ALLE, 3), ...punkteIn([0, 1], 2)],
  },
  springt: ["hell", "dunkel"],
  pflicht: true,
  tiefe: 5,
  ausgang: (lage, zuege) => {
    if (!amBrett(lage.steine, lage.dran).length) return { sieger: andere(lage.dran), grund: `${NAME[lage.dran]} hat keine Steine mehr.` };
    if (!zuege.length) return { sieger: andere(lage.dran), grund: `${NAME[lage.dran]} kann nicht mehr ziehen.` };
    if (dreimal(lage)) return { sieger: null, grund: "Dreimal dieselbe Lage: unentschieden." };
    return lage.ruhig >= RUHE_BIS_REMIS ? { sieger: null, grund: "25 Züge lang hat keiner geschlagen: unentschieden." } : null;
  },
  ansage: (lage, schlagen) => (schlagen ? `${NAME[lage.dran]} muss schlagen.` : `${NAME[lage.dran]} zieht einen Stein.`),
  wert: (lage) => 100 * (amBrett(lage.steine, "hell").length - amBrett(lage.steine, "dunkel").length),
});

const MITTE = punktname(2, 2);
const JAEGER = [...punkteIn(ALLE, 4), ...punkteIn(ALLE, 3)];
/** Die Randsteine der mittleren Reihe; bei elf und zehn Jägern fehlen sie. */
const RANDJAEGER = punkteIn([0, 4], 2);

/**
 * Die Hasenjagd: ein heller Hase gegen dunkle Jäger.
 *
 * @param jaeger Zwölf, elf oder zehn; je weniger, desto schwerer für die Jäger.
 */
export const hasenjagd = (jaeger: 10 | 11 | 12): Brettspiel => sprungspiel({
  aufstellung: { hell: [MITTE], dunkel: [...JAEGER, ...RANDJAEGER.slice(0, jaeger - 10)] },
  springt: ["hell"],
  pflicht: false,
  tiefe: 7,
  ausgang: (lage, zuege) => {
    if (amBrett(lage.steine, "dunkel").length <= JAEGER_VERLIEREN_MIT) return { sieger: "hell", grund: "Nur noch neun Jäger: Der Hase gewinnt." };
    if (lage.dran === "hell" && !zuege.length) return { sieger: "dunkel", grund: "Der Hase ist umzingelt: Die Jäger gewinnen." };
    return dreimal(lage) ? { sieger: "hell", grund: "Dreimal dieselbe Lage: Der Hase gewinnt." } : null;
  },
  ansage: (lage) => (lage.dran === "hell" ? "Der Hase ist dran." : "Die Jäger ziehen einen Stein."),
  wert: (lage) => {
    const besetzt = aufBrett(lage.steine);
    const hase = amBrett(lage.steine, "hell")[0];
    // Was der Hase von seinem Punkt aus noch erreichen kann: Je kleiner der Raum, desto näher sind die Jäger am Ziel.
    const erreicht = new Set([hase.ort]);
    for (const p of erreicht) for (const n of brett.nachbarn.get(p) ?? []) if (!besetzt.has(n)) erreicht.add(n);
    return -60 * amBrett(lage.steine, "dunkel").length + 8 * erreicht.size + 3 * schritte(lage.steine, hase).length;
  },
});
