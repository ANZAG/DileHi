import { useId, useState, type ReactNode } from "react";
import { Minus, Plus, Search, SlidersHorizontal, X } from "lucide-react";
import { nachMuster } from "@/lib/datumsmuster";
import { euro } from "@/lib/geld";
import { KATEGORIE, type Auslage } from "@/lib/auslagen";
import { filtere, gruppiere, MERKMALE, nameZu, standName, summe, wertVon, type Filter, type Merkmal, type Umfeld } from "./gruppen";

type Filtermerkmal = keyof Filter;
const FILTER: Record<Exclude<Filtermerkmal, "monat">, [name: string, alle: string]> = {
  mitglied: ["Mitglied", "Alle"], termin: ["Veranstaltung", "Alle"], stand: ["Stand", "Jeder"], art: ["Art", "Alle"], jahr: ["Jahr", "Alle"],
};
/** Bei wenigen Einträgen wären Suche und Gruppen mehr zu lesen als die Liste selbst. */
const WERKZEUG_AB = 6;

interface Props extends Umfeld {
  auslagen: Auslage[];
  /** Ob dabeisteht, von wem eine Auslage ist. */
  mitNamen?: boolean;
  gruppe?: Merkmal;
  /** Knöpfe an einer Zeile. */
  knoepfe?: (a: Auslage) => ReactNode;
  /** Platz unter einer Zeile, etwa für eine Rückfrage. */
  darunter?: (a: Auslage) => ReactNode;
}

/** Das Jahr steht nur dabei, wenn es nicht das laufende ist. */
const tag = (d: string) => nachMuster(d, d.startsWith(String(new Date().getFullYear())) ? "d. MMMM" : "d. MMMM yyyy");
const anzahl = (n: number) => (n === 1 ? "1 Auslage" : `${n} Auslagen`);

/** Auslagen zum Durchsuchen, Filtern und Gruppieren; jede Gruppe zeigt ihre Summe und klappt auf. */
export default function Auslagenliste({ auslagen, mitNamen, gruppe: anfangs, knoepfe, darunter, ...umfeld }: Props) {
  const [suche, setSuche] = useState("");
  const [filter, setFilter] = useState<Filter>({});
  const [filtert, setFiltert] = useState(false);
  const [gruppe, setGruppe] = useState<Merkmal | undefined>(anfangs);
  const [umgeschaltet, setUmgeschaltet] = useState<Record<string, boolean>>({});
  const id = useId();

  const treffer = filtere(auslagen, filter, suche, umfeld);
  const gesetzt = (Object.entries(filter) as [Filtermerkmal, string][]).filter(([, wert]) => wert);
  const gruppen = gruppe ? gruppiere(treffer, gruppe, umfeld) : [];
  const merkmale = (Object.keys(MERKMALE) as Merkmal[]).filter((m) => mitNamen || m !== "mitglied");

  const zeile = (a: Auslage) => (
    <li key={a.id}>
      <p>
        <b>{a.title}</b>
        <small>{[
          mitNamen && gruppe !== "mitglied" && umfeld.nameVon(a.user_id), tag(a.spent_on), gruppe !== "art" && KATEGORIE[a.category],
          gruppe !== "termin" && a.event_id && nameZu("termin", a.event_id, umfeld), gruppe !== "stand" && standName(a.status, umfeld.kasse),
        ].filter(Boolean).join(", ")}</small>
        {a.note && <small>„{a.note}“</small>}
        {a.decision_note && <small className="vermerk">Kasse: {a.decision_note}</small>}
      </p>
      <strong className={a.status === "rejected" ? "weg" : ""}>{euro(a.amount)}</strong>
      <span className="knoepfe">{knoepfe?.(a)}</span>
      {darunter?.(a)}
    </li>
  );

  const waehle = ([m, [name, alle]]: [string, [string, string]]) => {
    const merkmal = m as Filtermerkmal;
    if (merkmal === "mitglied" && !mitNamen) return null;
    const werte = merkmal === "jahr"
      ? [...new Set(auslagen.map((a) => wertVon(a, "jahr")))].sort().reverse().map((wert) => ({ wert, name: wert }))
      : gruppiere(auslagen, merkmal, umfeld);
    return (
      <label key={m}>{name}
        <select value={filter[merkmal] ?? ""} onChange={(e) => setFilter({ ...filter, [merkmal]: e.target.value || undefined })}>
          <option value="">{alle}</option>
          {werte.map((w) => <option key={w.wert} value={w.wert}>{w.name}</option>)}
        </select>
      </label>
    );
  };

  return (
    <div className="auslagen">
      {auslagen.length >= WERKZEUG_AB && (
        <>
          <div className="auslagen-suche">
            <label><Search size={20} aria-hidden />
              <input type="search" value={suche} onChange={(e) => setSuche(e.target.value)} aria-label="Auslagen durchsuchen" placeholder="Suchen" />
            </label>
            <button type="button" className="knopf hell" aria-expanded={filtert} aria-controls={id} onClick={() => setFiltert(!filtert)}>
              <SlidersHorizontal size={18} aria-hidden /> Filter
            </button>
          </div>
          {filtert && <div className="auslagen-filter" id={id}>{Object.entries(FILTER).map(waehle)}</div>}
          {gesetzt.length > 0 && (
            <div className="filterreihe gesetzt">
              {gesetzt.map(([m, wert]) => (
                <button key={m} type="button" aria-label={`Filter ${nameZu(m, wert, umfeld)} entfernen`} onClick={() => setFilter({ ...filter, [m]: undefined })}>
                  {nameZu(m, wert, umfeld)} <X size={16} aria-hidden />
                </button>
              ))}
            </div>
          )}
          <div className="gruppenwahl" role="group" aria-label="Gruppieren nach">
            <span>Gruppieren nach</span>
            <div className="filterreihe">
              {merkmale.map((m) => (
                <button key={m} type="button" aria-pressed={gruppe === m} onClick={() => { setGruppe(gruppe === m ? undefined : m); setUmgeschaltet({}); }}>{MERKMALE[m]}</button>
              ))}
            </div>
          </div>
          <p className="auslagen-summe" aria-live="polite">{anzahl(treffer.length)}{treffer.length > 0 && <>, zusammen <b>{euro(summe(treffer))}</b></>}</p>
        </>
      )}

      {gruppen.map((g) => {
        // Beim Prüfen zählt, was zu tun ist; sonst sind erst einmal die Summen gefragt.
        const vonSelbst = gruppen.length === 1 || !!suche || (gruppe === "stand" && ["submitted", "approved"].includes(g.wert));
        const offen = umgeschaltet[g.wert] ?? vonSelbst;
        return (
          <section key={g.wert} className="auslagen-gruppe">
            <h2><button type="button" aria-expanded={offen} aria-controls={`${id}-${g.wert}`} onClick={() => setUmgeschaltet({ ...umgeschaltet, [g.wert]: !offen })}>
              <b>{g.name}</b><small>{anzahl(g.auslagen.length)}</small><strong>{euro(g.summe)}</strong>
              {offen ? <Minus size={20} aria-hidden /> : <Plus size={20} aria-hidden />}
            </button></h2>
            {offen && <ul id={`${id}-${g.wert}`}>{g.auslagen.map(zeile)}</ul>}
          </section>
        );
      })}
      {!gruppe && treffer.length > 0 && <ul>{treffer.map(zeile)}</ul>}
      {treffer.length === 0 && <p className="leer">{auslagen.length ? "Dazu passt keine Auslage." : "Noch keine Auslagen."}</p>}
    </div>
  );
}
