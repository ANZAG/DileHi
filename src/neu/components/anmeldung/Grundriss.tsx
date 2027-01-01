import type { ReactNode } from "react";
import { Check, Plus } from "lucide-react";

/** Maße eines Zeltes, wie sie im Profil, in der Anmeldung und bei den Vereinszelten stehen. */
export interface Zeltmasse {
  shape: string;
  diameter?: number | string | null;
  length?: number | string | null;
  width?: number | string | null;
}

const zahl = (w: number | string | null | undefined) => Number(String(w ?? "").replace(",", ".")) || 0;
const meter = (w: number) => String(w).replace(".", ",");

/** Größe in Worten, z. B. „5 m rund“ oder „4 × 3 m“. */
export function zeltgroesse(z: Zeltmasse): string {
  if (z.shape === "circle") return zahl(z.diameter) ? `${meter(zahl(z.diameter))} m rund` : "Größe fehlt";
  return zahl(z.length) && zahl(z.width) ? `${meter(zahl(z.length))} × ${meter(zahl(z.width))} m` : "Größe fehlt";
}

/**
 * Grundriss von oben. Alle Zelte stehen im selben Maßstab, damit man ihre Größe
 * vergleichen kann, ohne Zahlen zu lesen.
 */
export function Grundriss({ zelt, hoechstens = 8 }: { zelt: Zeltmasse; hoechstens?: number }) {
  const rund = zelt.shape === "circle";
  const b = Math.max(1, rund ? zahl(zelt.diameter) : zahl(zelt.length));
  const h = Math.max(1, rund ? zahl(zelt.diameter) : zahl(zelt.width));
  return (
    <svg className="grundriss" viewBox={`0 0 ${hoechstens} ${hoechstens}`} aria-hidden="true">
      {rund ? (
        <>
          <circle cx={hoechstens / 2} cy={hoechstens / 2} r={b / 2} />
          <circle className="mast" cx={hoechstens / 2} cy={hoechstens / 2} r={0.16} />
        </>
      ) : (
        <>
          <rect x={(hoechstens - b) / 2} y={(hoechstens - h) / 2} width={b} height={h} rx={0.18} />
          <path d={`M${(hoechstens - b) / 2} ${hoechstens / 2}h${b}`} />
        </>
      )}
    </svg>
  );
}

/** Ein Zelt als Kachel mit Grundriss; ein Tipp nimmt es dazu oder wieder heraus. */
export function Zeltkachel({
  zelt, name, zusatz, gewaehlt, fest = false, onTipp, hoechstens, children,
}: {
  zelt: Zeltmasse;
  name: string;
  zusatz?: string;
  gewaehlt: boolean;
  /** Steht schon über eine Anmeldung fest und lässt sich hier nicht ändern. */
  fest?: boolean;
  onTipp: () => void;
  hoechstens?: number;
  children?: ReactNode;
}) {
  return (
    <div className={`zeltkachel${gewaehlt ? " an" : ""}`}>
      <button type="button" aria-pressed={gewaehlt} disabled={fest} onClick={onTipp}>
        <Grundriss zelt={zelt} hoechstens={hoechstens} />
        <span><b>{name}</b><small>{zeltgroesse(zelt)}{zusatz ? `, ${zusatz}` : ""}</small></span>
        <i aria-hidden>{gewaehlt ? <Check size={16} strokeWidth={2.6} /> : <Plus size={16} />}</i>
      </button>
      {children}
    </div>
  );
}
