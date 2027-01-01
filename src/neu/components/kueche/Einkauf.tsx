import { useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import { Abschnitt } from "@/neu/components/anmeldung/Dashboard";
import { Haken, Loeschzeile, Zustaendig, type Mitglied } from "@/neu/components/planung/Bausteine";
import type { Mithilfe } from "@/neu/components/planung/usePlanung";
import Zettel from "@/neu/components/planung/Zettel";
import { GRUNDEINKAUF, leseZutat, mengeAlsText, type Einkaufsstand, type Posten } from "./kueche";

/** Der Einkaufszettel: rechnet sich aus dem Essensplan, wird im Laden abgehakt. */
export default function Einkauf({ posten, stand, titel, mitglieder, ich, onChange, mithilfe }: {
  posten: Posten[];
  stand: Einkaufsstand;
  titel?: string;
  mitglieder: Mitglied[];
  ich?: string;
  /** Ohne Angabe lässt sich nur übernehmen, was frei ist, und abhaken, was man übernommen hat. */
  onChange?: (stand: Einkaufsstand) => void;
  mithilfe: Mithilfe;
}) {
  const [neu, setNeu] = useState("");
  const fehlend = GRUNDEINKAUF.filter((g) => !posten.some((p) => p.name.toLowerCase() === g.name.toLowerCase()));
  const nimm = (sachen: typeof GRUNDEINKAUF) => onChange?.({ ...stand, eigene: [...(stand.eigene ?? []), ...sachen.map((s) => ({ id: crypto.randomUUID(), ...s }))] });
  const offen = posten.filter((p) => !p.gekauft);
  const gaenge = [...new Set(posten.map((p) => p.gang))];
  const nameVon = (id?: string) => mitglieder.find((m) => m.id === id)?.display_name;
  const kippe = (p: Posten) => {
    if (!onChange) return mithilfe.hake("shopping", p.id, "da", p.gekauft ? null : p.menge ?? 1);
    const da = { ...stand.da };
    if (p.gekauft) delete da[p.id]; else da[p.id] = p.menge ?? 1;
    onChange({ ...stand, da });
  };
  const dazu = (e: FormEvent) => {
    e.preventDefault();
    const z = leseZutat(neu);
    if (!z) return;
    nimm([z]);
    setNeu("");
  };
  return (
    <>
      {posten.length > 0
        ? <Zettel name="Einkaufszettel" hinweis={offen.length === 0 ? "Alles besorgt" : `${offen.length} von ${posten.length} noch zu besorgen`} titel={titel}
            abschnitte={gaenge.map((g) => [g, offen.filter((p) => p.gang === g).map((p) => [mengeAlsText({ ...p, menge: p.rest ?? p.menge }), p.name, nameVon(p.wer) && `(${nameVon(p.wer)})`].filter(Boolean).join(" "))])} />
        : <p className="dash-satz">Sobald im Essensplan Zutaten stehen, erscheinen sie hier zusammengezählt.</p>}
      {gaenge.map((g) => (
        <Abschnitt key={g} titel={g}>
          <ul className="einkauf">
            {posten.filter((p) => p.gang === g).map((p) => (
              <Loeschzeile key={p.id} was={p.name} className={p.gekauft ? "fertig" : ""} onWeg={onChange && p.eigen && p.fuer.length === 0 ? () => onChange({ ...stand, eigene: stand.eigene?.filter((z) => `${z.name.toLowerCase()}|${z.einheit ?? ""}` !== p.id) }) : undefined}>{(papierkorb) => <>
                <Haken an={p.gekauft} was={`${p.name} besorgt`} onTipp={onChange || (ich && p.wer === ich) ? () => kippe(p) : undefined} />
                <p><b>{p.name}</b><small>{p.rest ? `Es kommen mehr: noch ${mengeAlsText({ menge: p.rest, einheit: p.einheit })} dazukaufen` : p.fuer.join(", ")}</small></p>
                <strong>{mengeAlsText(p)}</strong>
                {!p.gekauft && <Zustaendig nurBild wer={p.wer} mitglieder={mitglieder} ich={ich} wofuer={`${p.name} besorgen`} nurIch={!onChange}
                  onWahl={(id) => (onChange ? onChange({ ...stand, wer: { ...stand.wer, [p.id]: id ?? "" } }) : mithilfe.uebernimm("shopping", p.id, !!id))} />}
                {papierkorb}
              </>}</Loeschzeile>
            ))}
          </ul>
        </Abschnitt>
      ))}
      {onChange && (
        <Abschnitt titel="Außerdem">
          {fehlend.length > 0 && (
            <div className="schongekocht grundeinkauf">
              <span>Brauchen wir immer, die Menge rechnet sich nach den Leuten:</span>
              {fehlend.map((g) => <button key={g.name} type="button" onClick={() => nimm([g])}>{g.name}</button>)}
              {fehlend.length > 1 && <button type="button" className="alles" onClick={() => nimm(fehlend)}>Alles auf die Liste</button>}
            </div>
          )}
          <form className="aufgabe-neu" onSubmit={dazu}>
            <input value={neu} onChange={(e) => setNeu(e.target.value)} aria-label="Weiterer Posten" placeholder="z. B. 2 Säcke Holzkohle" />
            <button type="submit" className="rund" aria-label="Auf die Liste setzen" disabled={!neu.trim()}><Plus size={20} /></button>
          </form>
        </Abschnitt>
      )}
    </>
  );
}
