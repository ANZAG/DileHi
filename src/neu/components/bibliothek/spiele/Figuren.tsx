import type { Figurenart } from "@/lib/spiele/typen";

interface Form {
  koerper: string;
  kugeln: [x: number, y: number, r: number][];
  /** Rillen: Höhe und halbe Breite. */
  zier: [number, number][];
}

const KOENIGIN: Form = { koerper: "M-5.6 8.4-4.7 1.6Q-4.5-2.7 0-2.7T4.7 1.6L5.6 8.4Z", kugeln: [[0, -4.2, 1.5]], zier: [[3, 4.8], [5, 5.1]] };
const ALTER: Form = { koerper: "M-5.2 8.4-4.6.4Q-4.3-2.6-2-2.8H2Q4.3-2.6 4.6.4L5.2 8.4Z", kugeln: [[-2.9, -3.7, 1.9], [2.9, -3.7, 1.9]], zier: [[3.6, 4.8]] };
const RITTER: Form = { koerper: "M-4.8 8.4-4.2-.6Q-4-5 .6-5.4L5.9-4.2 6.2-2 3.5-.4 4.8 8.4Z", kugeln: [], zier: [[3.6, 4.4]] };
const VENDE: Form = { koerper: "M-3.7 8.4-2.5 1.2H2.5L3.7 8.4Z", kugeln: [[0, -0.9, 2.8]], zier: [] };

/**
 * Die schlichten Formen der Zeit: Knopf beim König, zwei Buckel beim Alten, einer
 * beim Ritter, zwei Hörner beim Roch. Die Figuren der großen Spiele folgen ihnen;
 * wer dort wie eine von ihnen zieht, sieht auch so aus.
 */
const FORM: Record<Figurenart, Form> = {
  "König": { koerper: "M-6.2 8.4-5.2-1.4Q-5-6 0-6T5.2-1.4L6.2 8.4Z", kugeln: [[0, -7.5, 1.7]], zier: [[0.4, 5.3], [2.8, 5.5]] },
  "Königin": KOENIGIN, Berater: KOENIGIN,
  Alter: ALTER, Elefant: ALTER,
  Ritter: RITTER, Pferd: RITTER,
  Vende: VENDE, Bauer: VENDE,
  Roch: { koerper: "M-5.2 8.4-4.3 1-6.4-5.2-4.4-6.4 0-1.6 4.4-6.4 6.4-5.2 4.3 1 5.2 8.4Z", kugeln: [], zier: [[3.8, 4.6]] },
  Turm: { koerper: "M-5.4 8.4-4.4 6.2V-2.4H-5.4V-6.6H-3V-4.8H-1.2V-6.6H1.2V-4.8H3V-6.6H5.4V-2.4H4.4V6.2L5.4 8.4Z", kugeln: [], zier: [[-2.4, 4.4], [6.2, 4.4]] },
  Kurier: { koerper: "M-4.8 8.4-3.8 1.4Q-3.6-2.6 0-8.4 3.6-2.6 3.8 1.4L4.8 8.4Z", kugeln: [], zier: [[1.8, 3.8], [4.4, 4.2]] },
  Rat: { koerper: "M-5.4 8.4-4.4.6H4.4L5.4 8.4ZM-3.4.6V-3.2H-5V-5.4H5V-3.2H3.4V.6Z", kugeln: [], zier: [[3.6, 4.7]] },
  Schleich: { koerper: "M-4.8 8.4-3.6.4-6.6-5.2-1.8-2.6 0-7 1.8-2.6 6.6-5.2 3.6.4 4.8 8.4Z", kugeln: [[-6.6, -5.6, 1.1], [0, -7.4, 1.1], [6.6, -5.6, 1.1]], zier: [[3.4, 4]] },
  Anqa: { koerper: "M-4.6 8.4-3.4 3.4-8.4-5Q-4.4-4.4-2-1.4L-1.6-6.4 2.6-7 5-5.2 1.8-4.4 2-1.4Q4.4-4.4 8.4-5L3.4 3.4 4.6 8.4Z", kugeln: [], zier: [[5.4, 3.8]] },
  "Löwe": { koerper: "M-4.8 8.4-4.2 1.4H4.2L4.8 8.4Z", kugeln: [[0, -2.6, 4.9], [0, -2.2, 2.9]], zier: [[4, 4.4]] },
  Nashorn: { koerper: "M-5 8.4-4.4.4Q-4-4 .6-4.2L3-3.6 5.8-9 6.4-1.4 3.8.6 5 8.4Z", kugeln: [], zier: [[3.8, 4.5]] },
  Giraffe: { koerper: "M-4.6 8.4-3.8 2-1.2-.4-.8-7.4.4-9.2 1.2-7.8 5-6.4 4.8-4.6 2-4.8 2.2.2 3.8 2 4.6 8.4Z", kugeln: [], zier: [[4.2, 4.1]] },
  Krokodil: { koerper: "M-5.2 8.4-4.4 2.4H-7.6V-.4L-5.4-3 7.8-3.4V-1.4L5.6-.6 4.6-1.4 3.4-.4 2.2-1.4 1-.2 7.6 1V2.4H4.4L5.2 8.4Z", kugeln: [[-3.2, -3.4, 1.3]], zier: [[4.8, 4.7]] },
};

/** Eine Schachfigur von vorn. */
export function Figurbild({ art }: { art: Figurenart }) {
  const { koerper, kugeln, zier } = FORM[art];
  return (
    <g className="figurbild">
      <ellipse className="schatten" cy={8.6} rx={6.6} ry={1.5} />
      {kugeln.map(([x, y, r], i) => <circle key={i} className="scheibe" cx={x} cy={y} r={r} />)}
      <path className="scheibe" d={koerper} />
      {zier.map(([y, halb]) => <line key={y} x1={-halb} x2={halb} y1={y} y2={y} />)}
    </g>
  );
}
