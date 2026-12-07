import { lazy, Suspense } from "react";
import { useSprache } from "@/hooks/useSprache";
import { abstandKlasse, breitenKlasse } from "../gestaltung";
import type { Zeitpunkt } from "../lagekarte/NassauKarte";
import { kartenQuelle } from "../lagekarte/quelle";
import type { Gemeinsam } from "./gemeinsam";

const Karte = lazy(() => import("../lagekarte/Lagekarte"));

/**
 * Eine Lagekarte Nassaus als eigener Baustein, etwa auf einer Epochenseite:
 * Ausschnitt um Rhein, Main und Lahn mit Übersicht und Legende, darunter
 * Bildunterschrift und Quellen.
 *
 * Die Karte ist immer quadratisch, weil der Ausschnitt fast quadratisch ist;
 * ein breites Format schnitte oben und unten Orte ab. Die Größe regelt allein
 * die Breite. Die Legende steht unter der Karte, weil sie bei schmaler Karte
 * auf ihr zu viel verdecken würde.
 */
export function Lagekarte({
  zeit, bildunterschrift, kartenbreite, breite, abstandOben, abstandUnten, abstand,
}: Gemeinsam & {
  zeit: Zeitpunkt;
  bildunterschrift?: string;
  kartenbreite?: "voll" | "mittel" | "schmal";
}) {
  const { t } = useSprache();
  const grenze =
    kartenbreite === "voll" ? ""
    : kartenbreite === "schmal" ? "max-w-sm mx-auto"
    : "max-w-lg mx-auto";
  return (
    <figure className={`${breitenKlasse(breite)} ${abstandKlasse(abstandOben, abstandUnten, abstand ?? "klein")}`}>
      <div className={`overflow-hidden rounded-lg border bg-card ${grenze}`}>
        <Suspense fallback={<div className="aspect-square" />}>
          <Karte zeit={zeit} legendeDarunter />
        </Suspense>
      </div>
      <figcaption className={`mt-2 space-y-1 ${grenze}`}>
        {bildunterschrift && <span className="block text-xs italic text-muted-foreground">{bildunterschrift}</span>}
        <span className="block text-[11px] leading-snug text-muted-foreground/80">{kartenQuelle(t, zeit)}</span>
      </figcaption>
    </figure>
  );
}
