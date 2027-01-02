const AUGEN: Record<number, [number, number][]> = {
  1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
  7: [[-1, -1], [1, -1], [-1, 0], [0, 0], [1, 0], [-1, 1], [1, 1]], 8: [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]],
};

/**
 * Ein Wurf: knöcherne Würfel, die über den Tisch rollen.
 *
 * @param wurf Zählt die Würfe; eine neue Zahl lässt die Würfel neu rollen.
 * @param offen Stellen der Würfel, die noch zu ziehen sind; die übrigen treten zurück.
 */
export function Wuerfel({ augen, wurf = 0, offen }: { augen: readonly number[]; wurf?: number; offen?: readonly number[] }) {
  return (
    <span className="wuerfel" role="img" aria-label={augen.length ? `Gewürfelt: ${augen.join(", ")}` : "Noch nicht gewürfelt"}>
      {augen.map((a, i) => (
        <svg key={`${wurf}-${i}`} viewBox="-10 -10 20 20" className={offen && !offen.includes(i) ? "verbraucht" : undefined} style={{ "--i": i } as React.CSSProperties} aria-hidden>
          <rect x={-9} y={-9} width={18} height={18} rx={3.6} />
          {AUGEN[a].map(([x, y]) => <circle key={`${x}${y}`} cx={x * 4.9} cy={y * 4.9} r={1.9} />)}
        </svg>
      ))}
    </span>
  );
}
