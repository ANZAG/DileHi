/** Ein Ort auf der Karte: entweder Wohnort von Mitgliedern oder Schauplatz von Veranstaltungen. */
export interface KartenOrt {
  schluessel: string;
  lat: number;
  lng: number;
  name: string;
  mitglieder: string[];
  termine: { id: string; title: string; start_date: string; all_day: boolean | null; location: string }[];
}

/** Ein oder mehrere Orte, die auf dieser Vergrößerung eine gemeinsame Markierung tragen. */
export interface Buendel {
  art: "mitglied" | "termin";
  orte: KartenOrt[];
  lat: number;
  lng: number;
  /** Mitglieder oder Veranstaltungen darin. */
  zahl: number;
  /** Um so viele Bildpunkte rückt das Zeichen zur Seite, damit es kein anderes verdeckt. */
  versatz: [number, number];
}

/** So dicht beieinander in Bildpunkten teilen sich Orte eine Markierung. */
const RADIUS = 44;

/** Abstand, den zwei Markierungen brauchen, damit beide ganz zu sehen sind. */
const ABSTAND = 36;

/** Lage in Bildpunkten auf einer Weltkarte dieser Vergrößerung (Mercator). */
function bildpunkt({ lat, lng }: { lat: number; lng: number }, zoom: number): [number, number] {
  const welt = 512 * 2 ** zoom;
  const s = Math.sin((lat * Math.PI) / 180);
  return [((lng + 180) / 360) * welt, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * welt];
}

const zahlVon = (o: KartenOrt) => o.termine.length || o.mitglieder.length;

/**
 * Fasst nahe Orte je Art zusammen und rückt Veranstaltungen zur Seite, die auf
 * einer Zahl von Mitgliedern lägen. Der Ort auf der Karte stimmt dabei weiter.
 *
 * @param zoom Vergrößerung in Stufen zu 512 Bildpunkten.
 */
export function buendle(orte: KartenOrt[], zoom: number): Buendel[] {
  const gruppen: { art: Buendel["art"]; orte: KartenOrt[]; p: [number, number] }[] = [];
  // Die größten zuerst: Um sie sammeln sich die kleinen, nicht umgekehrt.
  for (const o of [...orte].sort((a, b) => zahlVon(b) - zahlVon(a) || a.schluessel.localeCompare(b.schluessel))) {
    const art = o.termine.length > 0 ? "termin" : "mitglied";
    const p = bildpunkt(o, zoom);
    const nah = gruppen.find((g) => g.art === art && Math.hypot(g.p[0] - p[0], g.p[1] - p[1]) < RADIUS);
    if (nah) nah.orte.push(o);
    else gruppen.push({ art, orte: [o], p });
  }

  // Wohnorte bleiben stehen, Veranstaltungen weichen ihnen und einander aus.
  const belegt = gruppen.filter((g) => g.art === "mitglied").map((g) => g.p);
  return gruppen.map(({ art, orte: darin, p }) => {
    let [x, y] = p;
    if (art === "termin") {
      for (const [mx, my] of belegt) {
        const d = Math.hypot(x - mx, y - my);
        if (d >= ABSTAND) continue;
        // Liegt beides genau aufeinander, geht der Termin nach rechts oben.
        const [dx, dy] = d < 1 ? [0.7, -0.7] : [(x - mx) / d, (y - my) / d];
        x = mx + dx * ABSTAND;
        y = my + dy * ABSTAND;
      }
      belegt.push([x, y]);
    }
    return {
      art,
      orte: darin,
      lat: darin[0].lat,
      lng: darin[0].lng,
      zahl: darin.reduce((s, o) => s + zahlVon(o), 0),
      versatz: [Math.round(x - p[0]), Math.round(y - p[1])],
    };
  });
}
