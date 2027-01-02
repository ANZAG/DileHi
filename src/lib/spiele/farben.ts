/** Die zwei Seiten der meisten Spiele. */
export const SEITEN = ["hell", "dunkel"] as const;
export type Seite = (typeof SEITEN)[number];
/** Die vier Jahreszeiten, in der Reihenfolge, in der sie ziehen. */
export const JAHRESZEITEN = ["gruen", "rot", "schwarz", "weiss"] as const;
/** Die sieben Planeten, vom äußersten zum innersten. */
export const PLANETEN = ["saturn", "jupiter", "mars", "sonne", "venus", "merkur", "mond"] as const;
export const FARBEN = [...SEITEN, ...JAHRESZEITEN, ...PLANETEN] as const;
/** Wem ein Stein gehört. */
export type Farbe = (typeof FARBEN)[number];

export const NAME: Record<Farbe, string> = {
  hell: "Hell", dunkel: "Dunkel", gruen: "Grün", rot: "Rot", schwarz: "Schwarz", weiss: "Weiß",
  saturn: "Saturn", jupiter: "Jupiter", mars: "Mars", sonne: "Sonne", venus: "Venus", merkur: "Merkur", mond: "Mond",
};
