import type { TentItem } from "@/components/evaluation/lagerzelte";

/** Seitenlänge eines Platzes, der für ein noch nicht angemeldetes Zelt frei bleibt, in Metern. */
const SEITE = 4;

/** Hängt den Zelten so viele freie Plätze für Nachzügler an. */
export const mitFreienPlaetzen = (zelte: TentItem[], anzahl: number): TentItem[] => [
  ...zelte,
  ...Array.from({ length: anzahl }, (_, i): TentItem => ({
    id: `frei-${i + 1}`, label: "frei", typeName: "", category: "frei", shape: "rect", guyRope: 0, innerW: SEITE, innerH: SEITE, w: SEITE, h: SEITE,
  })),
];
