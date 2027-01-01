import { nachMuster } from "@/lib/datumsmuster";
import { Abschnitt } from "@/neu/components/anmeldung/Dashboard";

export interface CateringDay {
  /** yyyy-MM-dd */
  day: string;
  total: number;
  /** Ernährungsweise → Anzahl. Schlüssel "—" steht für "keine Angabe". */
  byDiet: Record<string, number>;
}

export interface AllergyNote {
  name: string;
  text: string;
}

interface Props {
  days: CateringDay[];
  /** Antwortmöglichkeiten des Ernährungsfeldes, in der Reihenfolge des Formulars. */
  dietOptions: string[];
  allergies: AllergyNote[];
  /** Erhebt das Formular überhaupt die Ernährungsweise? */
  hasDiet: boolean;
}

const NO_ANSWER = "—";
/** Farben der Ernährungsweisen in der Reihenfolge des Formulars. */
export const ERNAEHRUNG_FARBEN = ["#ffc124", "#9a5b00", "#121212", "#b9b2a2", "#e3d9bd"];

/** Verpflegung je Tag als Balken: Länge für die Personen, Farbe für die Ernährungsweise, die Zahl steht im Balken. */
export default function EvalCatering({ days, dietOptions, allergies, hasDiet }: Props) {
  if (days.length === 0) return null;
  const arten = [...dietOptions, NO_ANSWER].filter((d) => days.some((t) => (t.byDiet[d] ?? 0) > 0));
  const mitArten = hasDiet && arten.length > 0;
  const hoechste = Math.max(1, ...days.map((d) => d.total));
  const name = (d: string) => (d === NO_ANSWER ? "Ohne Angabe" : /keine einschr/i.test(d) ? "Alles" : d);

  return (
    <div className="dash-spalten">
    <Abschnitt titel="Portionen je Tag">
      {mitArten && (
        <ul className="essen-legende">
          {arten.map((d, i) => <li key={d}><i style={{ background: ERNAEHRUNG_FARBEN[i % ERNAEHRUNG_FARBEN.length] }} />{name(d)} <b>{days.reduce((s, t) => s + (t.byDiet[d] ?? 0), 0)}</b></li>)}
        </ul>
      )}
      <ul className="essen">
        {days.map((t) => {
          const teile = mitArten ? arten.filter((d) => t.byDiet[d]) : [];
          return (
            <li key={t.day}>
              <span>{nachMuster(t.day, "EEEEEE d.")}</span>
              <span className="balken">
                <span style={{ width: `${(t.total / hoechste) * 100}%` }}>
                  {teile.length > 0
                    ? teile.map((d) => {
                        const i = arten.indexOf(d);
                        return <i key={d} style={{ flexGrow: t.byDiet[d], background: ERNAEHRUNG_FARBEN[i % ERNAEHRUNG_FARBEN.length], color: i === 1 || i === 2 ? "#fff" : "#121212" }} title={`${name(d)}: ${t.byDiet[d]}`}>{t.byDiet[d]}</i>;
                      })
                    : <i style={{ flexGrow: 1, background: ERNAEHRUNG_FARBEN[0] }} />}
                </span>
              </span>
              <b aria-label={`${t.total} Personen`}>{t.total}</b>
            </li>
          );
        })}
      </ul>
    </Abschnitt>
      {allergies.length > 0 && (
        <Abschnitt titel="Allergien">
          <ul className="dash-zeilen">{allergies.map((a, i) => <li key={`${a.name}-${i}`}><p><b>{a.text}</b><small>{a.name}</small></p></li>)}</ul>
        </Abschnitt>
      )}
    </div>
  );
}
