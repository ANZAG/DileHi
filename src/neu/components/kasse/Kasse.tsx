import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { LayoutGrid, List } from "lucide-react";
import { ladeBeitragssaetze, ladeBeitragszahler, mitgliedSchluessel } from "@/daten/mitglieder";
import { useAnsicht } from "@/hooks/useMerker";
import { Bankverbindung } from "@/neu/components/kasse/Bankverbindung";
import { beitragsjahre, satzFuer } from "@/neu/components/kasse/beitragssatz";
import { Beitragssaetze } from "@/neu/components/kasse/Beitragssaetze";
import { Kassenbuch } from "@/neu/components/kasse/Kassenbuch";

/** Die Beiträge aller Mitglieder, für wen die Kasse führt. Steht in der Verwaltung und unter „Kasse“. */
export default function Kasse() {
  const [jahre] = useState(() => beitragsjahre());
  const [jahr, setJahr] = useState(jahre[0]);
  const [ansicht, setzeAnsicht] = useAnsicht("beitraege-ansicht");
  const { data: mitglieder } = useQuery({ queryKey: mitgliedSchluessel.beitragszahler(), queryFn: ladeBeitragszahler });
  const { data: saetze } = useQuery({ queryKey: mitgliedSchluessel.beitragssaetze(), queryFn: ladeBeitragssaetze });
  if (!mitglieder || !saetze) return null;

  const kacheln = ansicht === "kacheln", andere = kacheln ? "Als Liste zeigen" : "Als Kacheln zeigen";
  return (
    <>
      <div className="werkzeug">
        <div className="umschalter" role="group" aria-label="Beitragsjahr">
          {jahre.map((j) => <button key={j} type="button" aria-pressed={j === jahr} onClick={() => setJahr(j)}>{j}</button>)}
        </div>
        <Beitragssaetze jahr={jahr} saetze={saetze} />
        <button type="button" className="rund" data-name={andere} aria-label={andere} onClick={() => setzeAnsicht(kacheln ? "liste" : "kacheln")}>
          {kacheln ? <List aria-hidden strokeWidth={1.7} /> : <LayoutGrid aria-hidden strokeWidth={1.7} />}
        </button>
      </div>
      {!saetze.some((s) => s.year === jahr) && (
        <p className="erklaert">Für {jahr} ist noch kein Beitrag festgelegt.{jahr === jahre[0] && " Trag ihn oben ein, dann steht hier, wer noch wie viel zahlt."}</p>
      )}
      <Kassenbuch key={jahr} jahr={jahr} mitglieder={mitglieder} satzVon={(m) => satzFuer(saetze, jahr, m.membership_type)} kacheln={kacheln} />
      <Bankverbindung />
    </>
  );
}
