import { useEffect, useRef, useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { Rahmen } from "@/components/bibliothek/Bausteine";
import HalteKnopf from "@/components/ui/HalteKnopf";
import { Ladekreis } from "@/components/ui/ladekreis";
import type { Antrag as Antragsdaten } from "@/daten/werkstatt";
import { WERKSTATT, istEigen } from "@/lib/werkstatt";
import { Antragsinhalt } from "@/neu/components/werkstatt/Antragsinhalt";
import { Buecher, Gesammeltes, Objektwunsch, Thema, Wuensche } from "@/neu/components/werkstatt/Antragsschritte";
import { useAngaben, useAntrag, useBetrachter, useWeiter, useZurueckziehen, type Speicherstand } from "@/neu/hooks/useWerkstatt";

const SCHRITTE = ["Thema", "Bücher", "Gesammeltes", "Wünsche", "Abschicken"];
const SPEICHERSTAND: Record<Speicherstand, string> = { gespeichert: "Gespeichert", speichert: "Wird gespeichert", fehler: "Nicht gespeichert. Prüfe deine Verbindung." };

/** Der Antrag: ein Buch in fünf kleinen Schritten, ein 3D-Wunsch auf einer Seite. */
export default function Antrag() {
  const { id = "" } = useParams();
  const ich = useBetrachter();
  const { data: antrag, isLoading } = useAntrag(id);
  if (isLoading) return <Ladekreis />;
  if (!antrag || !istEigen(antrag, ich) || (antrag.status !== "draft" && antrag.status !== "requested")) return <Navigate to={antrag ? `${WERKSTATT}/${id}` : WERKSTATT} replace />;
  return <Bogen key={antrag.id} antrag={antrag} />;
}

function Bogen({ antrag }: { antrag: Antragsdaten }) {
  const { id } = antrag;
  const gehe = useNavigate();
  const { werte: v, setze, stand, sichern } = useAngaben(antrag);
  const weiter = useWeiter();
  const zurueckziehen = useZurueckziehen();
  const [fehlt, setFehlt] = useState(false);
  const [sendet, setSendet] = useState(false);
  const oben = useRef<HTMLDivElement>(null);
  const buch = v.kind === "book";
  const schritt = buch ? Math.min(v.step, SCHRITTE.length - 1) : 0;
  const letzter = !buch || schritt === SCHRITTE.length - 1;
  const entwurf = v.status === "draft";

  const erstes = useRef(true);
  useEffect(() => {
    if (erstes.current) {
      erstes.current = false;
      return;
    }
    oben.current?.focus({ preventScroll: true });
    scrollTo({ top: 0 });
  }, [schritt]);

  const themaFehlt = () => {
    if (v.title.trim()) return false;
    setFehlt(true);
    document.getElementById("thema")?.focus();
    return true;
  };
  const zu = (n: number) => { if (n === 0 || !themaFehlt()) setze({ step: n }); };
  const sende = async () => {
    if (themaFehlt()) return;
    setSendet(true);
    try {
      if (!entwurf) setze({ step: 0 });
      await sichern();
      if (entwurf) await weiter.mutateAsync({ id, zu: "requested" });
      gehe(`${WERKSTATT}/${id}`, { replace: true });
      scrollTo({ top: 0 });
    } catch {
      // Warum es nicht ging, steht schon in der Meldung und in der Fußleiste.
      setSendet(false);
    }
  };
  const loesche = () => zurueckziehen.mutate(id, { onSuccess: () => gehe(WERKSTATT, { replace: true }) });
  const aendere: typeof setze = (neu) => {
    if (neu.title) setFehlt(false);
    setze(neu);
  };
  const teil = { v, setze: aendere };
  return (
    <Rahmen krumen={[{ label: "Wissensbibliothek", to: "/intern/bibliothek" }, { label: "Bücherwerkstatt", to: WERKSTATT }]} titel={buch ? "Neues Buch" : "In 3D wünschen"}>
      <div className="werkstatt">
        {buch && (
          <nav className="antragsschritte" aria-label="Schritte">
            <p aria-hidden>Schritt {schritt + 1} von {SCHRITTE.length}</p>
            <ol>{SCHRITTE.map((s, i) => <li key={s} className={i < schritt ? "war" : ""}><button type="button" aria-current={i === schritt ? "step" : undefined} onClick={() => zu(i)}>{s}</button></li>)}</ol>
          </nav>
        )}
        <div className="antragsbogen" ref={oben} tabIndex={-1}>
          {!buch ? <Objektwunsch {...teil} fehlt={fehlt} />
            : schritt === 0 ? <Thema {...teil} fehlt={fehlt} />
              : schritt === 1 ? <Buecher {...teil} />
                : schritt === 2 ? <Gesammeltes {...teil} />
                  : schritt === 3 ? <Wuensche {...teil} />
                    : (
                      <>
                        <h2>Stimmt alles so?</h2>
                        <Antragsinhalt v={v} onAendern={zu} />
                        <p className="lead">Das Buch schreibt eine KI aus deinen Angaben und weiteren Quellen. Deine Dateien sehen nur du, wer den Antrag freigibt, und die KI.</p>
                      </>
                    )}
          {!buch && <p className="lead">Die Modelle baut eine KI. Deine Fotos sehen nur du, wer den Wunsch freigibt, und die KI.</p>}
        </div>
        {/* Ohne das nähme das Feld beim Drücken erst seine Zeile auf, der Knopf rutschte weg und der Klick ginge ins Leere. */}
        <div className={`fussleiste ${buch ? "" : "fest"}`} onMouseDown={(e) => e.preventDefault()}>
          {buch && schritt > 0 && <button type="button" className="knopf hell" onClick={() => zu(schritt - 1)}>Zurück</button>}
          <span role="status">{v.title.trim() && (schritt === 1 && v.source_ids.length && stand === "gespeichert" ? `${v.source_ids.length} gewählt, gespeichert` : SPEICHERSTAND[stand])}</span>
          <button type="button" className="knopf" disabled={sendet} onClick={() => (letzter ? void sende() : zu(schritt + 1))}>
            {!letzter ? "Weiter" : !entwurf ? "Fertig" : buch ? "Beantragen" : "Wunsch abschicken"}
          </button>
        </div>
        {entwurf && v.title && letzter && <div className="verwerfen"><HalteKnopf was="Entwurf löschen" disabled={zurueckziehen.isPending} onGehalten={loesche} /></div>}
      </div>
    </Rahmen>
  );
}
