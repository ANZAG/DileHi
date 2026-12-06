import { useState, type ImgHTMLAttributes } from "react";
import { srcsetVon } from "@/lib/bildfassungen.mjs";

/** Ein Bild aus der Ablage, so wie die Abfragen es liefern. */
export interface GespeichertesBild {
  src: string;
  alt: string;
  breite?: number | null;
  hoehe?: number | null;
  fassungen?: number[] | null;
}

/**
 * Zeigt ein Bild aus der Ablage mit seinen kleineren Fassungen (`srcset`,
 * src/lib/bildfassungen.mjs).
 *
 * `sizes="auto"` geht nur bei `loading="lazy"` und nur, wenn die Breite vom
 * Platz kommt und nicht vom Bild – sonst nimmt Chrome 300 px an und das Bild
 * wird unscharf. Die Angabe dahinter gilt für Browser ohne „auto“.
 *
 * Breite und Höhe halten den Platz frei, damit der Text beim Laden nicht
 * springt. Fehlt eine Fassung, fällt das Bild auf das Original zurück.
 */
export function SpeicherBild({
  bild, sizes = "100vw", vorrang = false, alt, width, height, onError, ...rest
}: Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "srcSet"> & {
  bild: GespeichertesBild;
  /** Das Bild im Kopf der Seite: sofort und vor allem anderen laden. */
  vorrang?: boolean;
}) {
  const [nurOriginal, setNurOriginal] = useState(false);
  const srcSet = nurOriginal ? undefined : srcsetVon(bild);
  return (
    // `loading`, `sizes` und `srcset` vor `src`: React setzt die Attribute in
    // dieser Reihenfolge, und manche Browser laden, sobald `src` dasteht.
    <img
      {...rest}
      {...(vorrang ? { fetchpriority: "high" } : {})}
      sizes={srcSet ? sizes : undefined}
      srcSet={srcSet}
      src={bild.src}
      alt={alt ?? bild.alt}
      width={width ?? bild.breite ?? undefined}
      height={height ?? bild.hoehe ?? undefined}
      onError={(e) => {
        if (srcSet) setNurOriginal(true);
        onError?.(e);
      }}
    />
  );
}
