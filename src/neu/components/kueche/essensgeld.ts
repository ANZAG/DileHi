import { aufCent } from "@/lib/geld";
import type { Person } from "@/neu/components/anmeldung/auswertung";
import { REIHE, type Mahlzeit } from "./kueche";

/** Eine Ausgabe, die aus dem gesammelten Geld bezahlt oder dafür ausgelegt wurde. */
export interface Topfausgabe {
  id: string;
  was: string;
  betrag: number;
  /** yyyy-MM-dd */
  am: string;
  /** Kennung des Mitglieds, das ausgelegt hat; ohne Angabe kam das Geld aus dem Pool. */
  wer?: string;
  beleg?: string;
}

export interface Essensgeld {
  /** Ohne Angabe legen alle zusammen, die mitessen. */
  zahlt?: "verein";
  /** Mahlzeit, z. B. „Abend“ → geschätzte Euro je Portion. */
  saetze?: Record<string, number>;
  /** Geschätzte Euro für alles, was zu keiner Mahlzeit gehört. */
  dazu?: number;
  /** Adresse des PayPal-Pools. */
  link?: string;
  /** Anmeldung → eingezahlter Betrag; der Name bleibt lesbar, wenn sich jemand wieder abmeldet. */
  gezahlt?: Record<string, { betrag: number; name: string; userId?: string }>;
  /** Was alle zusammen eingezahlt haben. Steht nur da, wenn `gezahlt` nicht alle Einzahlungen enthält, weil sie jemand nicht sehen darf. */
  gesamt?: { eingezahlt: number; zahler: number };
  ausgaben?: Topfausgabe[];
  /** Alles ist eingekauft, jetzt wird ausgeglichen. */
  fertig?: boolean;
  /** Zeile des Ausgleichs → schon überwiesener Betrag, negativ bei einer Nachzahlung. */
  beglichen?: Record<string, number>;
  /** Ausgegebene Euro je Person und Tag; Anhaltspunkt für die nächste Veranstaltung. */
  wirklichJeTag?: number;
}

const summe = (zahlen: number[]) => zahlen.reduce((s, n) => s + n, 0);

export interface Vorschuss { person: Person; roh: number; betrag: number }

export interface Schaetzung {
  /** Je Art der Mahlzeit die Portionen über alle Tage. */
  arten: { art: string; portionen: number }[];
  /** Was das Essen voraussichtlich kostet. */
  kosten: number;
  /** Was jeder vorher gibt, auf ganze Euro aufgerundet; das ist zugleich die Reserve. */
  vorschuss: Vorschuss[];
  soll: number;
  /** Vorschuss für jemanden, der an allen Tagen da ist. */
  ganz: number;
  personentage: number;
}

/** Rechnet aus den Preisen je Portion aus, was jeder nach seinen Tagen vorher geben sollte. */
export function schaetze(plan: Mahlzeit[], personen: Person[], geld: Essensgeld): Schaetzung {
  const esser = personen.filter((p) => p.tage.length > 0);
  const personentage = summe(esser.map((p) => p.tage.length));
  const platz = (art: string) => (REIHE.includes(art) ? REIHE.indexOf(art) : REIHE.length);
  const arten = [...new Set(plan.map((m) => m.art))].sort((a, b) => platz(a) - platz(b)).map((art) => ({
    art, portionen: summe(plan.filter((m) => m.art === art).map((m) => esser.filter((p) => p.tage.includes(m.tag)).length)),
  }));
  const fuerTage = (tage: string[]) =>
    summe(plan.filter((m) => tage.includes(m.tag)).map((m) => geld.saetze?.[m.art] ?? 0)) + ((geld.dazu ?? 0) / Math.max(1, personentage)) * tage.length;
  const vorschuss = esser.map((person): Vorschuss => {
    const roh = fuerTage(person.tage);
    return { person, roh, betrag: Math.ceil(aufCent(roh)) };
  });
  const ganz = Math.ceil(aufCent(fuerTage([...new Set(plan.map((m) => m.tag))])));
  return { arten, kosten: aufCent(summe(vorschuss.map((v) => v.roh))), vorschuss, soll: summe(vorschuss.map((v) => v.betrag)), ganz, personentage };
}

export interface Ausgleich {
  id: string;
  name: string;
  /** Eingezahltes und Ausgelegtes zusammen. */
  gegeben: number;
  anteil: number;
  /** Positiv: bekommt zurück. Negativ: gibt noch etwas dazu. */
  saldo: number;
  /** Was davon noch zu überweisen ist. */
  offen: number;
}

/**
 * Teilt die wirklichen Ausgaben auf alle auf, die mitgegessen haben, im selben
 * Verhältnis wie der Vorschuss. Wer etwas ausgelegt hat, bekommt es angerechnet.
 * Die Summe der Salden ist genau das, was noch im Pool liegt.
 */
export function gleicheAus({ vorschuss }: Schaetzung, geld: Essensgeld, nameVon: (id: string) => string | undefined): Ausgleich[] {
  const kosten = summe((geld.ausgaben ?? []).map((a) => a.betrag));
  const nachTagen = vorschuss.every((v) => v.roh === 0);
  const gewicht = (v: Vorschuss) => (nachTagen ? v.person.tage.length : v.roh);
  const alles = summe(vorschuss.map(gewicht)) || 1;
  const zeilen = new Map<string, { name: string; gegeben: number; anteil: number }>();

  // Fortlaufend gerundet, damit die Anteile auf den Cent die Ausgaben ergeben.
  let bisher = 0;
  for (const v of vorschuss) {
    const davor = aufCent((bisher / alles) * kosten);
    bisher += gewicht(v);
    zeilen.set(v.person.id, { name: v.person.name, gegeben: geld.gezahlt?.[v.person.id]?.betrag ?? 0, anteil: aufCent(aufCent((bisher / alles) * kosten) - davor) });
  }
  for (const [id, z] of Object.entries(geld.gezahlt ?? {})) if (!zeilen.has(id)) zeilen.set(id, { name: z.name, gegeben: z.betrag, anteil: 0 });
  for (const a of geld.ausgaben ?? []) {
    if (!a.wer) continue;
    const id = vorschuss.find((v) => v.person.userId === a.wer)?.person.id ?? `mitglied-${a.wer}`;
    const z = zeilen.get(id) ?? { name: nameVon(a.wer) ?? "Mitglied", gegeben: 0, anteil: 0 };
    zeilen.set(id, { ...z, gegeben: z.gegeben + a.betrag });
  }
  return [...zeilen].map(([id, z]) => {
    const saldo = aufCent(z.gegeben - z.anteil);
    return { id, ...z, saldo, offen: aufCent(saldo - (geld.beglichen?.[id] ?? 0)) };
  }).sort((a, b) => a.name.localeCompare(b.name, "de"));
}

export const eingesammelt = (geld: Essensgeld) => geld.gesamt?.eingezahlt ?? summe(Object.values(geld.gezahlt ?? {}).map((z) => z.betrag));

/** Kurzer Stand für die Übersicht der Küche. */
export function geldstand(s: Schaetzung, geld: Essensgeld, nameVon: (id: string) => string | undefined) {
  if (s.kosten === 0) return { stand: "Noch nicht geschätzt", anteil: 0, offen: "offen" };
  if (geld.fertig && geld.gesamt) return { stand: "Wird ausgeglichen", anteil: 0 };
  if (geld.fertig) {
    const alle = gleicheAus(s, geld, nameVon).filter((z) => z.saldo !== 0);
    const n = alle.filter((z) => z.offen !== 0).length;
    return { stand: n === 0 ? "Alles ausgeglichen" : `Ausgleich: ${alle.length - n} von ${alle.length} erledigt`, anteil: alle.length === 0 ? 1 : 1 - n / alle.length, offen: n === 0 ? undefined : `${n} offen` };
  }
  const da = geld.gesamt?.zahler ?? s.vorschuss.filter((v) => (geld.gezahlt?.[v.person.id]?.betrag ?? 0) >= v.betrag).length;
  const n = s.vorschuss.length;
  return { stand: `${da} von ${n} haben eingezahlt`, anteil: n === 0 ? 0 : Math.min(1, da / n), offen: da < n ? `${n - da} offen` : undefined };
}
