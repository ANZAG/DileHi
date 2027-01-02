const EINHEITEN = ["vh", "svh"] as const;

/** Niedriger ist kein sichtbares Fenster, etwa bei einem Reiter, der im Hintergrund lädt. */
const MINDESTHOEHE = 200;

function messen() {
  const probe = document.createElement("div");
  probe.style.cssText = "position:fixed;top:0;width:0;visibility:hidden";
  document.documentElement.append(probe);
  for (const einheit of EINHEITEN) {
    probe.style.height = `100${einheit}`;
    const hoehe = probe.getBoundingClientRect().height;
    if (hoehe >= MINDESTHOEHE) document.documentElement.style.setProperty(`--fest-${einheit}`, `${hoehe / 100}px`);
  }
  probe.remove();
}

/**
 * Hält auf Touchgeräten die Fensterhöhe fest, mit der die Stile rechnen.
 *
 * Edge, Chrome und andere Browser auf dem iPhone ändern `vh` und sogar `svh`,
 * während die Adressleiste ein- und ausfährt. Ein Abschnitt von 210vh weiter
 * oben schöbe dann bei jeder Bewegung alles darunter um das Doppelte mit, und
 * der Text spränge unter dem Finger. Neu gemessen wird erst, wenn sich die
 * Breite ändert, also beim Drehen.
 *
 * Die Stile lesen den Wert über `scripts/festeFensterhoehe.mjs`.
 */
export function fensterhoeheFesthalten() {
  if (!window.matchMedia?.("(hover: none) and (pointer: coarse)").matches) return;
  let breite = window.innerWidth;
  let gemessen = false;
  const pruefen = () => {
    if (gemessen && window.innerWidth === breite) return;
    breite = window.innerWidth;
    messen();
    gemessen = document.documentElement.style.getPropertyValue("--fest-vh") !== "";
  };
  pruefen();
  window.addEventListener("resize", () => {
    const gedreht = window.innerWidth !== breite;
    pruefen();
    // Beim Drehen melden iPhone-Browser die neue Breite, bevor die Höhe stimmt.
    if (gedreht) window.setTimeout(messen, 400);
  });
}
