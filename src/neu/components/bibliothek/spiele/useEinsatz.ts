import { useCallback, useEffect, useState } from "react";
import { merker } from "@/lib/merker";
import { aufDemTisch, biete, geraetAntwortet, geraetSetzt, haltMit, hoechstens, leererTisch, stelleAuf, zahleAnteil, zahleAus, type Tisch } from "@/lib/spiele/einsatz";

/** So lange überlegt das Gerät sichtbar, bevor es setzt oder antwortet. */
const BEDENKZEIT_MS = 1000;
const MERKER = "dilehi.spiele.muenzen";
/** Beim Panquist stellt einer allein den ganzen Einsatz auf. */
const ALLEIN_GESTELLT = 4;

interface Einsatzlage<S extends string> {
  spieler: readonly [S, S];
  /** Wen das Gerät führt. */
  geraet: S | null;
  dran: S;
  /** Zählt weiter, sobald jemand etwas tut; je Stand darf man nur einmal nachsetzen. */
  stand: number;
  /** Noch hat niemand geworfen oder gezogen. */
  amAnfang: boolean;
  /** Darf, wer dran ist, jetzt nachsetzen? */
  darfNachsetzen: boolean;
  /** Steht fest, sobald das Spiel zu Ende ist; `null` heißt unentschieden. */
  sieger: S | null | undefined;
  /** So viele der aufgestellten Einsätze bringt der Sieg; sonst alles. */
  ertrag?: number;
  /** Stellt den Einsatz allein auf, ohne dass jemand mitgehen muss. */
  stelltAllein?: S;
  /** Wie wahrscheinlich jemand gewinnt, 0 bis 1; danach entscheidet das Gerät. */
  aussicht: (wer: S) => number;
}

/** Was zuletzt am Tisch geschah und gesagt werden soll. */
type Nachricht<S> = { was: "gewinnt"; wer: S; wieViel: number } | { was: "zurueck" } | { was: "zuviel"; wer: S };

interface Tischstand<S extends string> {
  tisch: Tisch<S>;
  aufgegeben?: S;
  /** Der Stand, in dem zuletzt jemand nachgesetzt hat. */
  nachgesetzt?: number;
  nachricht?: Nachricht<S>;
}

/** Münzen setzen, mitgehen, nachsetzen und aufgeben, zu zweit oder mit dem Gerät als Gegner. */
export function useEinsatz<S extends string>({ spieler, geraet, dran, stand, amAnfang, darfNachsetzen, sieger, ertrag, stelltAllein, aussicht }: Einsatzlage<S>) {
  const [an, setAn] = useState(() => merker.lies(MERKER) === "an");
  const [{ tisch, aufgegeben, nachgesetzt, nachricht }, setzeStand] = useState<Tischstand<S>>(() => ({ tisch: leererTisch(spieler) }));
  const [a, b] = spieler;
  const gegen = (wer: S) => (wer === a ? b : a);
  const leer = !aufDemTisch(tisch);
  const pleite = spieler.find((wer) => !tisch.beutel[wer] && !tisch.liegt[wer]);
  const fragt = tisch.gebot ? gegen(tisch.gebot.von) : undefined;
  const mussSetzen = an && leer && amAnfang && !pleite && sieger === undefined && !aufgegeben;
  const kannNachsetzen = an && !leer && !fragt && darfNachsetzen && !stelltAllein && nachgesetzt !== stand && hoechstens(tisch, spieler, dran) > 0;

  const setze = (wer: S, wieViel: number) => setzeStand({ tisch: biete(tisch, wer, wieViel), nachgesetzt: stand });
  const halte = (wer: S) => setzeStand({ tisch: haltMit(tisch, wer), nachgesetzt: stand });
  const gibAuf = (wer: S) => {
    // Vor dem ersten Wurf ist noch nichts verloren: Der Einsatz war nur zu hoch.
    if (amAnfang) return setzeStand({ tisch: zahleAus(tisch, spieler, null), nachricht: { was: "zuviel", wer } });
    setzeStand({ tisch: zahleAus(tisch, spieler, gegen(wer)), aufgegeben: wer, nachricht: { was: "gewinnt", wer: gegen(wer), wieViel: aufDemTisch(tisch) } });
  };
  const antworte = () => {
    const mehr = geraetAntwortet(tisch, spieler, geraet!, aussicht(geraet!));
    if (mehr === null) gibAuf(geraet!);
    else if (mehr && !amAnfang) setze(geraet!, mehr);
    else halte(geraet!);
  };

  const geraetIstGefragt = an && !!geraet && fragt === geraet;
  const geraetEroeffnet = mussSetzen && !stelltAllein && dran === geraet;
  useEffect(() => {
    if (!geraetIstGefragt && !geraetEroeffnet) return;
    const uhr = setTimeout(() => (geraetIstGefragt ? antworte() : setze(geraet!, geraetSetzt(tisch, spieler, geraet!, 0.5))), BEDENKZEIT_MS);
    return () => clearTimeout(uhr);
    // Antwort und Einsatz hängen nur vom Tisch ab; alles andere ändert sich erst nach der Antwort.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geraetIstGefragt, geraetEroeffnet, tisch]);

  if (mussSetzen && stelltAllein) setzeStand({ tisch: stelleAuf(tisch, stelltAllein, ALLEIN_GESTELLT) });
  if (an && sieger !== undefined && !leer) {
    const danach = sieger !== null && ertrag ? zahleAnteil(tisch, spieler, sieger, ertrag) : zahleAus(tisch, spieler, sieger);
    setzeStand({ tisch: danach, nachricht: sieger === null ? { was: "zurueck" } : { was: "gewinnt", wer: sieger, wieViel: ertrag ? Math.min(ertrag, aufDemTisch(tisch)) : aufDemTisch(tisch) } });
  }

  return {
    an, tisch, aufgegeben, nachricht, pleite, fragt, mussSetzen, kannNachsetzen,
    /** Das Spiel ruht, bis gesetzt und gehalten ist. */
    ruht: mussSetzen || (an && (!!fragt || (!!pleite && amAnfang))),
    hoechstens: (wer: S) => hoechstens(tisch, spieler, wer),
    setze, halte, gibAuf,
    /** Lässt das Gerät vor seinem Zug nachsetzen; `true` heißt, es hat gesetzt und wartet auf Antwort. */
    geraetSetztNach: () => {
      if (!geraet || !kannNachsetzen) return false;
      const mehr = geraetSetzt(tisch, spieler, geraet, aussicht(geraet));
      if (mehr) setze(geraet, mehr);
      return mehr > 0;
    },
    schalte: (neu: boolean) => {
      merker.setze(MERKER, neu ? "an" : null);
      setAn(neu);
      setzeStand({ tisch: leererTisch(spieler) });
    },
    /** Räumt für ein neues Spiel auf; was noch liegt, geht zurück. */
    raeume: useCallback(() => setzeStand((s) => ({ tisch: zahleAus(s.tisch, [a, b], null) })), [a, b]),
    verteileNeu: () => setzeStand({ tisch: leererTisch(spieler) }),
  };
}

export type Einsatz<S extends string> = ReturnType<typeof useEinsatz<S>>;
