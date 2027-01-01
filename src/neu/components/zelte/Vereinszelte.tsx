import { Link } from "react-router-dom";
import { useVereinszelte } from "@/daten/vereinszelte";
import { Abschnitt } from "@/neu/components/anmeldung/Dashboard";
import { Zeltkachel } from "@/neu/components/anmeldung/Grundriss";
import { standflaeche } from "@/components/evaluation/lagerflaeche";
import { vereinszelt } from "@/components/evaluation/lagerzelte";

/** Die Zelte des Vereins im Stellplan: antippen, was mitkommt. */
export default function Vereinszelte({ gewaehlt, onWahl, pflegbar }: {
  gewaehlt: string[];
  /** Ohne Angabe nur Anzeige. */
  onWahl?: (ids: string[]) => void;
  pflegbar: boolean;
}) {
  const { data: alle = [] } = useVereinszelte();
  const zurWahl = alle.filter((z) => !z.retired || gewaehlt.includes(z.id));
  const vollstaendig = zurWahl.every((z) => gewaehlt.includes(z.id));
  if (zurWahl.length === 0 && !pflegbar) return null;
  return (
    <Abschnitt
      titel="Zelte des Vereins"
      zusatz={(
        <div className="zeltbestand-taten">
          {onWahl && zurWahl.length > 1 && <button type="button" className="textknopf" onClick={() => onWahl(vollstaendig ? [] : zurWahl.map((z) => z.id))}>{vollstaendig ? "Keine" : "Alle"}</button>}
          {pflegbar && <Link className="textknopf" to="/intern/zeltplaner/vereinszelte">Pflegen</Link>}
        </div>
      )}
    >
      <div className="zeltkacheln">
        {zurWahl.map((z) => (
          <Zeltkachel
            key={z.id} zelt={z} name={z.name} gewaehlt={gewaehlt.includes(z.id)} fest={!onWahl}
            zusatz={z.guy_rope > 0 ? `mit Seilen\u00a0${standflaeche(vereinszelt(z)!).toFixed(0)}\u00a0m²` : undefined}
            onTipp={() => onWahl?.(gewaehlt.includes(z.id) ? gewaehlt.filter((id) => id !== z.id) : [...gewaehlt, z.id])}
          />
        ))}
      </div>
    </Abschnitt>
  );
}
