import { Fragment, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Cake, X } from "lucide-react";
import { ladeGeburtsdaten, mitgliedSchluessel } from "@/daten/mitglieder";
import { useAuth } from "@/hooks/useAuth";

const TAG = 86_400_000;
const FENSTER = 7;

/** Tage bis zum nächsten Geburtstag, 0 = heute. */
function tageBis(geburtstag: string): number {
  const heute = new Date();
  const von = Date.UTC(heute.getFullYear(), heute.getMonth(), heute.getDate());
  const g = new Date(geburtstag);
  const dieses = Date.UTC(heute.getFullYear(), g.getMonth(), g.getDate());
  return Math.round(((dieses < von ? Date.UTC(heute.getFullYear() + 1, g.getMonth(), g.getDate()) : dieses) - von) / TAG);
}

const wann = (tage: number) => (tage === 0 ? "heute" : tage === 1 ? "morgen" : tage === 2 ? "übermorgen" : `in ${tage} Tagen`);

/** Wer heute oder in den nächsten sieben Tagen Geburtstag hat: der Nächste groß, die Übrigen darunter. */
export default function BirthdayBanner() {
  const { user } = useAuth();
  const [weg, setWeg] = useState(false);
  const { data = [] } = useQuery({
    queryKey: mitgliedSchluessel.geburtstage(),
    queryFn: async () => (await ladeGeburtsdaten())
      .flatMap((p) => (p.birthdate ? [{ name: p.display_name, tage: tageBis(p.birthdate) }] : []))
      .filter((p) => p.tage <= FENSTER)
      .sort((a, b) => a.tage - b.tage),
    enabled: !!user,
    staleTime: 3_600_000,
  });
  if (weg || data.length === 0) return null;

  const vorn = data.filter((p) => p.tage === data[0].tage);
  const danach = data.slice(vorn.length);
  return (
    <aside className="geburtstag" aria-label="Geburtstage">
      <i><Cake aria-hidden strokeWidth={1.6} /></i>
      <p>
        <b>
          {vorn.map((p, i) => <Fragment key={p.name}>{i > 0 && (i === vorn.length - 1 ? " und " : ", ")}{p.name}</Fragment>)}
          {vorn.length > 1 ? " haben " : " hat "}{wann(data[0].tage)} Geburtstag
        </b>
        {danach.length > 0 && <small>Danach {danach.map((p) => `${p.name} ${wann(p.tage)}`).join(", ")}</small>}
      </p>
      <button type="button" onClick={() => setWeg(true)} aria-label="Geburtstage ausblenden"><X aria-hidden strokeWidth={1.7} /></button>
    </aside>
  );
}
