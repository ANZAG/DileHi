import { Check } from "lucide-react";
import type { Stand, Vorgang } from "@/daten/werkstatt";
import { datumDe } from "@/lib/datum";
import { istEigen, type Betrachter } from "@/lib/werkstatt";

const WEG: Stand[] = ["requested", "waiting", "building", "review", "second_reading", "published"];
/** Anmerkungen gehören noch zum Prüfen; das Ja des Gegenlesers führt schon zum Veröffentlichen. */
const NEBENSTAENDE: Partial<Record<Stand, Stand>> = { revising: "review", approved: "published", postponed: "waiting", declined: "waiting" };
const stelle = (s: Stand) => WEG.indexOf(NEBENSTAENDE[s] ?? s);

type Schritt = [stand: Stand, titel: string, sonst: string];

function schritte(v: Vorgang, ich: Betrachter): Schritt[] {
  const eigen = istEigen(v, ich);
  const pruefer = eigen ? "Du" : v.requester_name ?? "Ein Mitglied";
  const freigabe = v.status === "postponed" ? "Zurückgestellt" : v.status === "declined" ? "Nicht angenommen" : v.kind === "book" ? "Wir sehen uns den Antrag an" : "Wir sehen uns den Wunsch an";
  if (v.kind === "model") {
    return [
      ["requested", "Gewünscht", ""], ["waiting", "Freigegeben", freigabe], ["building", "Das Modell entsteht", ""],
      ["review", eigen ? "Du siehst es dir an" : `${pruefer} sieht es sich an`, "Mit Anmerkungen, wenn etwas nicht stimmt"], ["published", "In der Bibliothek", ""],
    ];
  }
  return [
    ["requested", "Beantragt", ""], ["waiting", "Freigegeben", freigabe], ["building", "Recherche und Schreiben", "Ein Buch nach dem anderen"],
    ["review", eigen ? "Du prüfst" : `${pruefer} prüft`, "Kapitel für Kapitel, mit Anmerkungen"],
    ["second_reading", "Gegenlesen", v.reader_name ?? "Eine zweite Person liest mit"], ["published", "In der Bibliothek", "Alle Mitglieder können es lesen"],
  ];
}

/** Der Weg des Antrags von oben nach unten, mit dem Tag oder dem, was noch kommt. */
export function Ablauf({ v, ich }: { v: Vorgang; ich: Betrachter }) {
  const hier = stelle(v.status);
  return (
    <ol className="ablauf">
      {schritte(v, ich).map(([stand, titel, sonst]) => {
        const n = WEG.indexOf(stand);
        const war = n < hier || v.status === "published";
        const tag = n <= hier ? v.dates[stand] : undefined;
        return (
          <li key={stand} className={war ? "war" : n === hier ? "jetzt" : ""} aria-current={n === hier && !war ? "step" : undefined}>
            <i>{war && <Check aria-hidden strokeWidth={2.6} />}</i>
            <b>{titel}</b>
            <small>{tag ? datumDe(tag) : sonst}</small>
          </li>
        );
      })}
    </ol>
  );
}
