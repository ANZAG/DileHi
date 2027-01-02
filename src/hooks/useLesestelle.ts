import { useLayoutEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useLocation, useNavigationType } from "react-router-dom";
import {
  andereSeite, gemerkteStelle, halteStelle, merkeRueckweg, merkeStelle, merktStelle, rueckwegAbonnieren, rueckwegZu, type Ort, type Rueckweg,
} from "@/lib/lesestelle";

/** So lange muss die Seite stehen, bevor sie sich die Stelle merkt; beim Rollen selbst wird nicht gemessen. */
const RUHE = 200;

/**
 * Jede neue Seite beginnt oben. In der Bibliothek führt „Zurück“ dagegen an
 * die Stelle, an der man war.
 */
export function useSeitenanfang() {
  const ort = useLocation();
  const art = useNavigationType();
  const letzter = useRef<Ort | null>(null);

  useLayoutEffect(() => {
    const vorher = letzter.current;
    letzter.current = ort;
    const merkt = merktStelle(ort.pathname);
    // Der Browser rollte sonst selbst, und zwar noch auf der alten Seite.
    window.history.scrollRestoration = merkt ? "manual" : "auto";
    if (vorher && art !== "POP") merkeRueckweg(vorher, ort);

    const stelle = gemerkteStelle(ort, art);
    if (!stelle && (!vorher || andereSeite(vorher, ort))) window.scrollTo({ top: 0, behavior: "instant" });
    if (!merkt) return;

    let haelt = !!stelle;
    const loslassen = stelle && halteStelle(stelle, () => { haelt = false; });
    let warten: ReturnType<typeof setTimeout> | undefined;
    const merken = () => { if (!haelt) merkeStelle(ort); };
    const planen = () => { clearTimeout(warten); warten = setTimeout(merken, RUHE); };
    window.addEventListener("scroll", planen, { passive: true });
    window.addEventListener("click", merken, { capture: true });
    return () => {
      clearTimeout(warten);
      window.removeEventListener("scroll", planen);
      window.removeEventListener("click", merken, { capture: true });
      loslassen?.();
    };
    // Jeder Schritt im Verlauf hat seinen eigenen `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ort.key]);
}

/** Ob die Seite an einer gemerkten Stelle aufgeht; dann gilt das Sprungziel in der Adresse nicht. */
export function useAnGemerkterStelle(): boolean {
  const ort = useLocation();
  const art = useNavigationType();
  // Nur der Stand beim Öffnen zählt: Kurz danach hat jede Seite eine gemerkte Stelle.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => !!gemerkteStelle(ort, art), [ort.key]);
}

/** Der Weg zurück an die Stelle im Buch, von der man kam; `null`, wenn man nicht vom Lesen kommt. */
export function useRueckweg(): Rueckweg | null {
  const { key } = useLocation();
  const weg = useSyncExternalStore(rueckwegAbonnieren, () => rueckwegZu(key));
  return useMemo(() => (weg ? (JSON.parse(weg) as Rueckweg) : null), [weg]);
}
