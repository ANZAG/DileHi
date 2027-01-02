import { useEffect, useMemo, useRef, type MouseEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AufbauGeber, gruppiere, type Block } from "./aufbau";
import { NEUE_BAUSTEINE } from "./bausteine";
import { useWanderndeBilder } from "./bewegung";
import type { KapitelAngaben } from "./typen";
import { rolleZu } from "./teile";
import { ZumAnfang } from "./ZumAnfang";
import "./website.css";

/**
 * Eine Seite der neuen Website aus ihren gespeicherten Bausteinen. Jedes
 * Kapitel umschließt seine Abschnitte.
 *
 * @param mitMarken Kennzeichnet in der Vorschau Texte, die der Verein noch nicht gelesen hat.
 */
export default function Website({ bausteine, mitMarken = false }: { bausteine: Block[]; mitMarken?: boolean }) {
  const wurzel = useRef<HTMLDivElement>(null);
  const aufbau = useMemo(() => ({ bausteine, mitMarken }), [bausteine, mitMarken]);
  const gruppen = useMemo(() => gruppiere(bausteine), [bausteine]);
  const gegliedert = bausteine.some((b) => b.type === "Kopfbild");
  const klick = useEigeneVerweise();
  useWanderndeBilder(wurzel);
  useSprungziel(bausteine);

  const zeichne = (b: Block, i: number) => {
    const Baustein = NEUE_BAUSTEINE[b.type];
    return Baustein ? <Baustein key={b.props?.id ?? i} {...b.props} /> : null;
  };
  return (
    <AufbauGeber value={aufbau}>
      <div ref={wurzel} className="website" tabIndex={-1} onClick={klick}>
        <div className={`seite${gegliedert ? " gegliedert" : ""}`}>
          {gruppen.map((gruppe, i) => {
            const [erster] = gruppe;
            if (erster.type !== "Kapitel") return zeichne(erster, i);
            const { anker } = (erster.props ?? {}) as unknown as KapitelAngaben;
            return <section key={erster.props?.id ?? i} className="zeitkapitel" id={anker}>{gruppe.map(zeichne)}</section>;
          })}
        </div>
        <ZumAnfang />
      </div>
    </AufbauGeber>
  );
}

/**
 * Verweise in formatierten Texten sind einfaches HTML; eigene Seiten öffnen
 * trotzdem ohne Neuladen, und Sprünge innerhalb der Seite gleiten.
 */
function useEigeneVerweise() {
  const gehe = useNavigate();
  return (e: MouseEvent) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const ziel = (e.target as Element).closest("a")?.getAttribute("href");
    const stelle = ziel?.startsWith("#") && document.getElementById(ziel.slice(1));
    if (stelle) {
      e.preventDefault();
      rolleZu(stelle);
      // Sonst läse ein Vorleseprogramm nach dem Sprung oben weiter.
      stelle.tabIndex = -1;
      stelle.focus({ preventScroll: true });
      window.history.replaceState(window.history.state, "", ziel);
      return;
    }
    if (!ziel?.startsWith("/") || ziel.startsWith("//")) return;
    e.preventDefault();
    gehe(ziel);
  };
}

/** Springt zu `#anker`, sobald die Seite steht: Beim Aufruf der Adresse gibt es das Ziel noch nicht. */
function useSprungziel(bausteine: Block[]) {
  const { hash, key } = useLocation();
  useEffect(() => {
    if (hash) document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView({ behavior: "instant" });
  }, [hash, key, bausteine]);
}
