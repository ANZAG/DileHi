import type { ReactNode } from "react";
import { Check, X } from "lucide-react";
import type { Antrag } from "@/daten/aufnahme";
import { nachMuster } from "@/lib/datumsmuster";

const EINZUG: Record<string, string> = { jaehrlich: "Jährlich", halbjaehrlich: "Halbjährlich" };

/** Antworten auf die Zusatzfragen des Antrags, lesbar gemacht. */
function zusatzfragen(roh: unknown): [string, string][] {
  if (!roh || typeof roh !== "object" || Array.isArray(roh)) return [];
  return Object.values(roh as Record<string, { label?: string; wert?: unknown }>)
    .filter((e) => e && typeof e === "object" && "wert" in e)
    .map(({ label, wert }) => [label ?? "", Array.isArray(wert) ? wert.join(", ") : typeof wert === "boolean" ? (wert ? "Ja" : "Nein") : String(wert ?? "")]);
}

/** Alles, was jemand im Antrag angegeben hat; leere Angaben fehlen. */
export function Antragsangaben({ antrag: a, children }: { antrag: Antrag; children?: ReactNode }) {
  const angaben: [string, string | null][] = [
    ["Anrede", a.salutation], ["E-Mail", a.email], ["Telefon", a.phone], ["Anschrift", `${a.street}, ${a.zip} ${a.city}`],
    ["Geburtsdatum", a.birthdate && nachMuster(a.birthdate, "d. MMMM yyyy")], ["Beitrag", EINZUG[a.contribution_interval] ?? a.contribution_interval],
    ...zusatzfragen(a.extra), ["Notiz", a.review_notes],
  ];
  const zusagen: [string, boolean, string][] = [["Satzung", a.statutes_accepted, "anerkannt"], ["Datenschutz", a.data_processing_accepted, "zugestimmt"]];
  return (
    <div className="antrag-angaben">
      <dl>
        {angaben.filter(([, wert]) => wert).map(([name, wert]) => <div key={name}><dt>{name}</dt><dd>{wert}</dd></div>)}
        {zusagen.map(([name, ja, wort]) => (
          <div key={name}><dt>{name}</dt><dd className={ja ? "" : "fehlt"}>{ja ? <Check size={17} aria-hidden /> : <X size={17} aria-hidden />}{ja ? wort : `nicht ${wort}`}</dd></div>
        ))}
      </dl>
      {children}
    </div>
  );
}
