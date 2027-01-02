/**
 * Die Adresse, die der Browser gerade zeigt.
 *
 * Der Router wechselt die Adresse sofort, die Seite dazu erscheint aber erst,
 * wenn ihr Programmteil geladen ist. Aus dem Unterschied liest
 * `Seitenwechsel`, dass jemand wartet. Der Router selbst meldet das in dieser
 * Bauart nicht.
 */
const hoerer = new Set<() => void>();
let eingerichtet = false;

function einrichten() {
  if (eingerichtet) return;
  eingerichtet = true;
  const melden = () => hoerer.forEach((h) => h());
  for (const art of ["pushState", "replaceState"] as const) {
    const echt = window.history[art];
    window.history[art] = function (this: History, ...angaben: Parameters<History["pushState"]>) {
      echt.apply(this, angaben);
      melden();
    };
  }
  window.addEventListener("popstate", melden);
}

export const adresseImBrowser = {
  abonnieren(h: () => void): () => void {
    einrichten();
    hoerer.add(h);
    return () => { hoerer.delete(h); };
  },
  lesen: (): string => window.location.href,
};

/**
 * Prüft, ob der Browser die Seite zeigt, die der Router gerade darstellt.
 *
 * Verglichen wird in der Schreibweise des Browsers: Der Router behält
 * Umlaute, wie der Code sie schrieb, der Browser kodiert sie.
 *
 * @param verweis Verweis des Routers auf seine Seite; beginnt er mit `#`,
 *                steht die Seite hinter der Raute.
 * @param adresse Volle Adresse im Browser.
 */
export function zeigtDieselbeSeite(verweis: string, adresse: string): boolean {
  const soll = new URL(verweis, adresse);
  const ist = new URL(adresse);
  if (verweis.startsWith("#")) return soll.hash === ist.hash;
  return soll.pathname === ist.pathname && soll.search === ist.search;
}
