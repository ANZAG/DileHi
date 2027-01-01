import { ALQUERQUE, hasenjagd } from "./alquerque";
import { muehlespiel } from "./muehle";
import { SCHACH_1300, SCHACH_KURZ, WUERFELSCHACH, ZWANGSSCHACH } from "./schach";
import type { Brettspiel } from "./typen";
import { WUERFELSPIELE, type Wuerfelspielart } from "./wuerfelspiele";
import { ALLE_STEINE, DOBLET } from "./zabel";

/** Die Brettspiele, deren Regeln das Gerät kennt, unter dem Namen aus den Kopfdaten. */
export const BRETTSPIELE = {
  "muehle-klein": muehlespiel({ brett: "muehle-klein", steine: 3, reiheGewinnt: true, nichtZuerst: "b2", tiefe: 5 }),
  muehle: muehlespiel({ brett: "muehle", steine: 9, tiefe: 3 }),
  "muehle-wuerfel": muehlespiel({ brett: "muehle", steine: 9, mitWuerfeln: true, tiefe: 3 }),
  alquerque: ALQUERQUE,
  hasenjagd: hasenjagd(12),
  "hasenjagd-11": hasenjagd(11),
  "hasenjagd-10": hasenjagd(10),
  "alle-steine": ALLE_STEINE,
  doblet: DOBLET,
  schach: SCHACH_1300,
  "schach-kurz": SCHACH_KURZ,
  "schach-zwang": ZWANGSSCHACH,
  "schach-wuerfel": WUERFELSCHACH,
} satisfies Record<string, Brettspiel>;

export type Brettspielart = keyof typeof BRETTSPIELE;

export const istBrettspiel = (regeln: string | undefined): regeln is Brettspielart => !!regeln && regeln in BRETTSPIELE;
export const istWuerfelspiel = (regeln: string | undefined): regeln is Wuerfelspielart => !!regeln && regeln in WUERFELSPIELE;
