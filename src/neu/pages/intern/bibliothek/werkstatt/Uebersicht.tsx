import { Link, useNavigate } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { Rahmen } from "@/components/bibliothek/Bausteine";
import { Ladekreis } from "@/components/ui/ladekreis";
import type { Antragsart, Vorgang } from "@/daten/werkstatt";
import { WERKSTATT, anteil, istEigen, lage, type Betrachter } from "@/lib/werkstatt";
import { Einband } from "@/neu/components/werkstatt/Einband";
import { useAntragAnlegen, useBetrachter, useVorgaenge } from "@/neu/hooks/useWerkstatt";

/** Ein Entwurf ohne Thema. Er steht nicht in der Liste und wird beim nächsten Antrag weiterbenutzt. */
const istLeer = (v: Vorgang) => v.status === "draft" && !v.title.trim();

function Zeile({ v, ich }: { v: Vorgang; ich: Betrachter }) {
  const { satz, dran } = lage(v, ich);
  return (
    <li>
      <Link to={v.status === "draft" ? `${WERKSTATT}/${v.id}/antrag` : `${WERKSTATT}/${v.id}`}>
        <Einband vorgang={v} voll={anteil(v)} klein />
        <span className="was"><b>{v.title}</b><small>{satz}</small></span>
        {dran ? <em className="marke">{dran}</em> : <ChevronRight aria-hidden strokeWidth={1.7} />}
      </Link>
    </li>
  );
}

/** Einstieg der Bücherwerkstatt: ein neues Buch beantragen und sehen, wie weit die übrigen sind. */
export default function Uebersicht() {
  const ich = useBetrachter();
  const gehe = useNavigate();
  const { data: vorgaenge = [], isLoading } = useVorgaenge();
  const anlegen = useAntragAnlegen();
  const faengtAn = async (art: Antragsart) => {
    const id = vorgaenge.find((v) => v.kind === art && istLeer(v))?.id ?? await anlegen.mutateAsync(art).catch(() => null);
    if (id) gehe(`${WERKSTATT}/${id}/antrag`);
  };
  const sichtbar = vorgaenge.filter((v) => !istLeer(v));
  const meine = sichtbar.filter((v) => istEigen(v, ich));
  const dran = sichtbar.filter((v) => !meine.includes(v) && lage(v, ich).dran);
  // Was fertig ist, steht im Regal.
  const andere = sichtbar.filter((v) => !meine.includes(v) && !dran.includes(v) && v.status !== "published");
  const abschnitte: [string, Vorgang[]][] = [["Du bist gefragt", dran], ["Von dir", meine], ["Von anderen", andere]];
  return (
    <Rahmen krumen={[{ label: "Wissensbibliothek", to: "/intern/bibliothek" }]} titel="Bücherwerkstatt">
      <div className="werkstatt">
        <section className="einladung">
          <h2>Welches Buch fehlt dir?</h2>
          <p>Nenn uns dein Thema und gib dazu, was du schon hast. Wir suchen weiter, schreiben das Buch, und du prüfst es.</p>
          <div>
            <button type="button" className="knopf" disabled={isLoading || anlegen.isPending} onClick={() => void faengtAn("book")}>Buch beantragen</button>
            <button type="button" className="leise-knopf" disabled={isLoading || anlegen.isPending} onClick={() => void faengtAn("model")}>Nur ein 3D-Objekt wünschen</button>
          </div>
        </section>
        {isLoading && <Ladekreis />}
        {abschnitte.map(([titel, liste]) => liste.length > 0 && (
          <section key={titel}><h2>{titel}</h2><ul className="vorgaenge">{liste.map((v) => <Zeile key={v.id} v={v} ich={ich} />)}</ul></section>
        ))}
        <p className="fussnote">Wir bauen ein Buch nach dem anderen. Die Texte schreibt eine KI aus euren Quellen; geprüft und veröffentlicht wird von euch.</p>
      </div>
    </Rahmen>
  );
}
