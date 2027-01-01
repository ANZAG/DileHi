import type { CSSProperties, ReactNode } from "react";
import { tageBis } from "@/lib/datum";
import { nachMuster } from "@/lib/datumsmuster";
import { Check } from "lucide-react";
import { tagesverlauf, type Fahrt, type Nacht, type Person } from "./auswertung";

const tagKurz = (t: string) => nachMuster(t, "EEEEEE d.");
export const tagLang = (t: string) => nachMuster(t, "EEEE");
/** Aufenthalt in Kurzform, z. B. „Sa 1. bis Mo 3.“ oder „nur So 2.“. */
export const aufenthalt = (p: Person) =>
  p.tage.length === 0 ? undefined : p.tage.length === 1 ? `nur ${tagKurz(p.tage[0])}` : `${tagKurz(p.tage[0])} bis ${tagKurz(p.tage.at(-1)!)}`;
export const zahlwort = (n: number, eins: string, viele: string) => `${n} ${n === 1 ? eins : viele}`;

/** Schwarz nur dort, wo noch etwas fehlt; was reicht, bleibt leise. */
export function Bedarf({ fehlt }: { fehlt: number }) {
  return fehlt > 0
    ? <span className="fehltmarke">{fehlt} {fehlt === 1 ? "fehlt" : "fehlen"}</span>
    : <span className="reichtmarke"><Check size={16} aria-hidden /> reicht</span>;
}

/** Ein Abschnitt mit Überschrift, ohne Rahmen. */
export function Abschnitt({ titel, zusatz, children }: { titel: string; zusatz?: ReactNode; children: ReactNode }) {
  return (
    <section className="dash-abschnitt">
      <header><h2>{titel}</h2>{zusatz}</header>
      {children}
    </section>
  );
}

/** Eine Reihe Namen unter einer kleinen Überschrift. */
export function Namen({ titel, namen }: { titel: string; namen: { name: string; zusatz?: string }[] }) {
  if (namen.length === 0) return null;
  return (
    <div className="dash-namen">
      <h3>{titel} <small>{namen.length}</small></h3>
      <ul>{namen.map((n, i) => <li key={`${n.name}-${i}`}>{n.name}{n.zusatz && <small>{n.zusatz}</small>}</li>)}</ul>
    </div>
  );
}

const Balken = ({ wert, von }: { wert: number; von: number }) => (
  <span className="dash-balken" style={{ "--breit": `${von ? (wert / von) * 100 : 0}%` } as CSSProperties}><i>{wert}</i></span>
);

export function Dabei({ personen, offeneMitglieder, schluss }: { personen: Person[]; /** Ohne Angabe bleibt weg, wer noch nicht geantwortet hat. */ offeneMitglieder?: string[]; schluss?: string | null }) {
  const tage = tagesverlauf(personen);
  const hoechste = Math.max(...tage.map((t) => t.da));
  const rest = schluss ? tageBis(schluss) : null;
  return (
    <div className="dash-spalten">
      {tage.length > 0 && (
        <Abschnitt titel="Tag für Tag">
          <ul className="dash-tage">
            {tage.map((t, i) => (
              <li key={t.tag}>
                <span>{tagKurz(t.tag)}</span>
                <Balken wert={t.da} von={hoechste} />
                <small>
                  {[
                    t.kommen > 0 && `${t.kommen} ${t.kommen === 1 ? "kommt" : "kommen"}${i > 0 ? " dazu" : ""}`,
                    t.gehen > 0 && i < tage.length - 1 && `${t.gehen} ${t.gehen === 1 ? "geht" : "gehen"}`,
                  ].filter(Boolean).join(", ")}
                </small>
              </li>
            ))}
          </ul>
        </Abschnitt>
      )}
      {offeneMitglieder && <Abschnitt titel="Noch keine Antwort">
        {rest !== null && schluss && (
          <p className="dash-satz">
            {rest < 0 ? "Die Anmeldung ist geschlossen." : <>Anmeldeschluss ist am <b>{nachMuster(schluss, "d. MMMM")}</b>, {rest === 0 ? "also heute" : `in ${zahlwort(rest, "Tag", "Tagen")}`}.</>}
          </p>
        )}
        {offeneMitglieder.length > 0
          ? <ul className="dash-chips">{offeneMitglieder.map((n) => <li key={n}>{n}</li>)}</ul>
          : <p className="dash-satz">Alle Mitglieder haben sich gemeldet.</p>}
      </Abschnitt>}
    </div>
  );
}

export function Schlafen({ personen, alle }: { personen: Person[]; alle: Nacht[] }) {
  const uebernachten = personen.filter((p) => p.tage.length > 1);
  return (
    <div className="dash-spalten">
      <Abschnitt titel="Nacht für Nacht">
        <ul className="dash-zeilen">
          {alle.map((n) => (
            <li key={n.von}>
              <p><b>{tagLang(n.von)} auf {tagLang(n.bis)}</b><small>{zahlwort(n.schlafen, "Person", "Personen")}, {zahlwort(n.betten, "Platz", "Plätze")} in Zelten</small></p>
              <Bedarf fehlt={n.fehlen} />
            </li>
          ))}
        </ul>
        <p className="dash-hinweis">Gezählt sind die Zelte aus den Anmeldungen. Ein Zelt steht, solange sein Besitzer da ist.</p>
      </Abschnitt>
      <div>
        <Namen titel="Haben noch Platz" namen={uebernachten.filter((p) => p.betten > 1).map((p) => ({ name: p.name, zusatz: `${p.betten - 1} frei` }))} />
        <Namen titel="Ohne eigenes Zelt" namen={uebernachten.filter((p) => p.betten === 0).map((p) => ({ name: p.name }))} />
      </div>
    </div>
  );
}

export function Fahren({ personen, alle }: { personen: Person[]; alle: Fahrt[] }) {
  const zeile = (f: Fahrt) => {
    if (f.suchen.length === 0) return "Alle fahren selbst";
    const suchen = zahlwort(f.suchen.length, "sucht einen Platz", "suchen einen Platz");
    return f.fahrer === 0 ? `${suchen}, aber niemand fährt` : `${suchen}, ${f.frei} ${f.frei === 1 ? "ist" : "sind"} frei`;
  };
  return (
    <div className="dash-spalten">
      <Abschnitt titel="Mitfahren">
        <ul className="dash-zeilen">
          {alle.map((f) => (
            <li key={f.richtung + f.tag}>
              <p><b>{f.richtung === "hin" ? "Hin" : "Zurück"} am {tagLang(f.tag)}</b><small>{zeile(f)}</small></p>
              <Bedarf fehlt={f.fehlen} />
            </li>
          ))}
        </ul>
      </Abschnitt>
      <div>
        <Namen titel="Fahren selbst" namen={personen.filter((p) => p.auto).map((p) => ({ name: p.name, zusatz: `${p.mitnehmen} frei` }))} />
        <Namen titel="Suchen eine Mitfahrt" namen={personen.filter((p) => !p.auto).map((p) => ({ name: p.name, zusatz: aufenthalt(p) }))} />
      </div>
    </div>
  );
}
