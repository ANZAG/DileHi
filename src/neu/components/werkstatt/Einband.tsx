import type { CSSProperties } from "react";
import { Box } from "lucide-react";
import type { Vorgang } from "@/daten/werkstatt";

/** Leinenfarben der Einbände; ein neues Buch bekommt seine nach der Kennung. */
const LEINEN = ["#6e2a33", "#8a6a2c", "#2c4a8a", "#4b4036"];

/**
 * Das Buch, wie weit es ist: erst ein gestrichelter Umriss, dann füllt es sich
 * mit jedem fertigen Kapitel, am Ende steht der fertige Einband.
 *
 * @param voll Zwischen 0 (nur beantragt) und 1 (alle Kapitel fertig).
 */
export function Einband({ vorgang, zeit, voll, klein }: { vorgang: Pick<Vorgang, "kind" | "id" | "title">; zeit?: string; voll: number; klein?: boolean }) {
  if (vorgang.kind === "model") return <div className={`modellbild ${klein ? "klein" : ""}`} aria-hidden><Box /></div>;
  const farbe = LEINEN[vorgang.id.charCodeAt(0) % LEINEN.length];
  return (
    <div className={`einband ${klein ? "klein" : ""} ${voll >= 1 ? "fertig" : ""}`} style={{ "--leinen": farbe, "--voll": `${voll * 100}%` } as CSSProperties} aria-hidden>
      <i />
      {!klein && <><b>{vorgang.title || "Ohne Titel"}</b><small>{zeit}</small></>}
    </div>
  );
}
