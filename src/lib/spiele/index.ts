import { ALQUERQUE, hasenjagd } from "./alquerque";
import { JAHRESZEITENSCHACH } from "./jahreszeiten";
import { muehlespiel } from "./muehle";
import { PLANETENZABEL, SPHAERENSCHACH } from "./planetenspiele";
import { GROSSES_SCHACH, GROSSES_WUERFELSCHACH, KURIERSPIEL, SCHACH_1300, SCHACH_KURZ, WUERFELSCHACH, ZWANGSSCHACH } from "./schach";
import type { Brettspiel } from "./typen";
import { WUERFELSPIELE, type Wuerfelspielart } from "./wuerfelspiele";
import {
  ALLE_STEINE, ANFANGSPAAR, DOBLET, FALLAS, FUENFZEHN_STEINE, HALBER_KAISER, HOEFISCHES_PUFF, KAISER, KOPF, KOPF_ZWEI_WUERFEL, LANGES_SPIEL, LAQUET, PUFF,
  REENCONTRAT, SECHS_ZWEI_EINS, ZABEL_28, dieWelt, zwoelfHunde,
} from "./zabel";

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
  "zwoelf-hunde": zwoelfHunde(1),
  "zwoelf-hunde-gross": zwoelfHunde(6),
  "langes-spiel": LANGES_SPIEL,
  puff: PUFF,
  "fuenfzehn-steine": FUENFZEHN_STEINE,
  fallas: FALLAS,
  kaiser: KAISER,
  "halber-kaiser": HALBER_KAISER,
  "sechs-zwei-eins": SECHS_ZWEI_EINS,
  anfangspaar: ANFANGSPAAR,
  "hoefisches-puff": HOEFISCHES_PUFF,
  kopf: KOPF,
  "kopf-zwei-wuerfel": KOPF_ZWEI_WUERFEL,
  laquet: LAQUET,
  reencontrat: REENCONTRAT,
  "zabel-28": ZABEL_28,
  "die-welt": dieWelt(12),
  "die-welt-kinder": dieWelt(6),
  "planeten-zabel": PLANETENZABEL,
  schach: SCHACH_1300,
  "schach-kurz": SCHACH_KURZ,
  "schach-zwang": ZWANGSSCHACH,
  "schach-wuerfel": WUERFELSCHACH,
  kurierspiel: KURIERSPIEL,
  "grosses-schach": GROSSES_SCHACH,
  "grosses-schach-wuerfel": GROSSES_WUERFELSCHACH,
  jahreszeiten: JAHRESZEITENSCHACH,
  sphaerenschach: SPHAERENSCHACH,
} satisfies Record<string, Brettspiel>;

export type Brettspielart = keyof typeof BRETTSPIELE;

export const istBrettspiel = (regeln: string | undefined): regeln is Brettspielart => !!regeln && regeln in BRETTSPIELE;
export const istWuerfelspiel = (regeln: string | undefined): regeln is Wuerfelspielart => !!regeln && regeln in WUERFELSPIELE;
