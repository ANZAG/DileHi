import { useContext, useMemo } from "react";
import { Ansichtswahl } from "./Ansicht";
import { Brett, istHasenjagd, type Brettprops } from "./Brett";
import { Brett3d } from "./Brett3d";
import { Wuerfel } from "./Wuerfel";

interface Spielbrettprops extends Brettprops {
  /** In 3D rollen die Würfel vor dem Brett; gezeichnet stehen sie an anderer Stelle der Seite. */
  wuerfel?: readonly number[] | null;
  /** Der wievielte Wurf es ist. */
  wurf?: number;
}

/** Ein Spielbrett in der Ansicht, die gerade gewählt ist: gezeichnet oder in 3D. */
export function Spielbrett({ wuerfel, wurf = 0, ...brett }: Spielbrettprops) {
  const ansicht = useContext(Ansichtswahl);
  const { art, steine, regeln, boden, ablage, zeige, blass, gewaehlt, tippbar, tippe, beschreibung } = brett;
  const ohneTippen = !tippe;
  const stand = useMemo(() => ({
    art, steine, ablage, zeige, blass, gewaehlt, tippbar: ohneTippen ? undefined : tippbar, paarweise: regeln === "doblet",
    hase: istHasenjagd(regeln) ? "hell" as const : undefined, wuerfel: wuerfel ? { augen: wuerfel, wurf } : undefined,
  }), [art, steine, ablage, zeige, blass, gewaehlt, tippbar, ohneTippen, regeln, wuerfel, wurf]);
  if (ansicht === "gezeichnet") return <Brett {...brett} />;
  return <Brett3d stand={stand} boden={boden} tippe={tippe} beschreibung={beschreibung} ersatz={<Brett {...brett} />} />;
}

const KEINE_STEINE: never[] = [];

/** Der Tisch eines Würfelspiels: nur die Würfel, groß. */
export function Wurftisch({ augen, wurf }: { augen: readonly number[]; wurf: number }) {
  const ansicht = useContext(Ansichtswahl);
  const stand = useMemo(() => ({ art: "tisch" as const, steine: KEINE_STEINE, nurWuerfel: true, wuerfel: augen.length ? { augen, wurf } : undefined }), [augen, wurf]);
  const gezeichnet = <div className="wurfplatz">{augen.length ? <Wuerfel augen={augen} wurf={wurf} /> : <p>Der Tisch ist leer.</p>}</div>;
  if (ansicht === "gezeichnet") return gezeichnet;
  return <Brett3d stand={stand} beschreibung={augen.length ? `Gewürfelt: ${augen.join(", ")}` : "Der Tisch ist leer"} ersatz={gezeichnet} />;
}
