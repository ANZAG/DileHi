import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { ChevronDown } from "lucide-react";
import { Rahmen } from "@/components/bibliothek/Bausteine";
import HalteKnopf from "@/components/ui/HalteKnopf";
import { Ladekreis } from "@/components/ui/ladekreis";
import type { Besorgung } from "@/daten/werkstatt";
import { useKategorien } from "@/hooks/useKategorien";
import { WERKSTATT, anteil, istEigen } from "@/lib/werkstatt";
import { Ablauf } from "@/neu/components/werkstatt/Ablauf";
import { Antragsinhalt } from "@/neu/components/werkstatt/Antragsinhalt";
import { Einband } from "@/neu/components/werkstatt/Einband";
import { Jetzt } from "@/neu/components/werkstatt/Jetzt";
import { useAntrag, useBesorgung, useBetrachter, useVorgaenge, useZurueckziehen } from "@/neu/hooks/useWerkstatt";

/** Bücher, an die nur ein Mensch herankommt. */
function Besorgungen({ liste }: { liste: Besorgung[] }) {
  const besorgung = useBesorgung();
  return (
    <section>
      <h2>Kannst du diese Bücher besorgen?</h2>
      <p className="lead">Frei im Netz gibt es sie nicht. Ausleihen und scannen genügt, und ohne sie geht es auch.</p>
      <ul className="fehlt-uns">
        {liste.map((b) => (
          <li key={b.id}>
            <span className="was"><b>{b.title}</b><small>{b.taken_by ? "Du kümmerst dich darum" : b.reason}</small></span>
            <span className="taten">
              {b.taken_by && <Link className="leise-knopf" to="/intern/quellen">Scannen</Link>}
              <button type="button" className="tat" disabled={besorgung.isPending} onClick={() => besorgung.mutate({ id: b.id, ja: !b.taken_by })}>{b.taken_by ? "Doch nicht" : "Besorge ich"}</button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Der Stand eines Antrags: was jetzt ansteht, der ganze Weg, und was darin steht. */
export default function VorgangSeite() {
  const { id = "" } = useParams();
  const ich = useBetrachter();
  const gehe = useNavigate();
  const kategorien = useKategorien();
  const { data: vorgaenge, isLoading } = useVorgaenge();
  const { data: antrag = null, isLoading: antragLaedt } = useAntrag(id);
  const zurueckziehen = useZurueckziehen();
  const v = vorgaenge?.find((x) => x.id === id);

  if (isLoading || antragLaedt) return <Ladekreis />;
  if (!v) return <Navigate to={WERKSTATT} replace />;
  if (v.status === "draft") return <Navigate to={`${WERKSTATT}/${id}/antrag`} replace />;

  const eigen = istEigen(v, ich);
  const zurueckziehbar = eigen && v.status === "requested";
  const zuBesorgen = eigen && ["requested", "waiting", "building", "revising"].includes(v.status) && !!antrag?.besorgungen.length;
  return (
    <Rahmen krumen={[{ label: "Wissensbibliothek", to: "/intern/bibliothek" }, { label: "Bücherwerkstatt", to: WERKSTATT }]} titel={v.title}>
      <div className="werkstatt">
        <div className="vorgang">
          <div className="links"><Einband vorgang={v} zeit={kategorien.find((k) => k.value === v.period)?.label} voll={anteil(v)} /></div>
          <div>
            <Jetzt key={v.status} vorgang={v} antrag={antrag} ich={ich} />
            <Ablauf v={v} ich={ich} />
            {zuBesorgen && <Besorgungen liste={antrag.besorgungen} />}
            {antrag && (eigen || ich.leitet) && (
              <details className="antrag-zeigen" open={ich.leitet && v.status === "requested"}>
                <summary>{v.kind === "book" ? "Der Antrag" : "Der Wunsch"}<ChevronDown aria-hidden strokeWidth={1.7} /></summary>
                <Antragsinhalt v={antrag} />
                {zurueckziehbar && (
                  <div className="zurueckziehen">
                    {ich.leitet && <Link className="leise-knopf" to={`${WERKSTATT}/${id}/antrag`}>Etwas ergänzen</Link>}
                    <HalteKnopf was="Zum Zurückziehen gedrückt halten" disabled={zurueckziehen.isPending} onGehalten={() => zurueckziehen.mutate(id, { onSuccess: () => gehe(WERKSTATT, { replace: true }) })} />
                  </div>
                )}
              </details>
            )}
          </div>
        </div>
      </div>
    </Rahmen>
  );
}
