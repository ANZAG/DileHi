import { useCallback } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Plus, Settings2, Share2 } from "lucide-react";
import { Rahmen, StufeAbzeichen } from "@/components/bibliothek/Bausteine";
import { TeilenKnopf } from "@/components/bibliothek/Teilen";
import { useBibliotheksrechte, useSeiten, useSuche } from "@/hooks/useBibliothek";
import { STUFE, type Stufe } from "@/lib/bibliothek";
import { WERKSTATT } from "@/lib/werkstatt";
import { SUCHT_AB, Suchfeld, Trefferliste } from "@/neu/components/bibliothek/Nachschlagen";
import { Quellenregal, Regal } from "@/neu/components/bibliothek/Regal";
import { Rundknopf } from "@/neu/components/intern/Rundknopf";

const ERKLAERUNG: Record<Stufe, string> = {
  Q: "Quelle oder Literatur mit Fundstelle.",
  F: "Ein Autor schätzt es so ein, veröffentlicht.",
  A: "Analogie oder Rückschluss – kein Beleg für unsere Einheit selbst.",
};

/**
 * Einstieg in die Wissensbibliothek: die Suche, das Regal mit den Bänden,
 * darunter die meistgenutzten Quellen und die drei Belegstufen.
 *
 * Die Suche hat den Fokus nicht von selbst – auf dem Handy würde sonst sofort
 * die Tastatur das Regal verdecken.
 */
export default function BibliothekStart() {
  const { pflegen, gast } = useBibliotheksrechte();
  const [params, setParams] = useSearchParams();
  const begriff = params.get("q") ?? "";
  const suche = useCallback((q: string) => setParams(q.trim() ? { q } : {}, { replace: true }), [setParams]);
  const sucht = begriff.trim().length >= SUCHT_AB;
  const { data: treffer = [], isFetching } = useSuche(begriff);

  return (
    <Rahmen
      krumen={[{ label: "Wissensbibliothek" }]}
      titel="Wissensbibliothek"
      aktion={!gast && (
        <>
          {pflegen && <TeilenKnopf ausloeser={<Rundknopf name="Teilen" icon={Share2} />} />}
          <Link to={WERKSTATT} className="neuesbuch" aria-label="Neues Buch"><Plus aria-hidden strokeWidth={2} /><span>Neues Buch</span></Link>
        </>
      )}
      weitere={pflegen ? [{ label: "Pflege", icon: Settings2, to: "/intern/verwaltung?reiter=bibliothek" }] : undefined}
    >
      <div className="bibliothek">
        <div className="suchzeile">
          <Suchfeld wert={begriff} onBegriff={suche} platzhalter="Stichwort oder Nummer" laedt={isFetching} />
        </div>
        {sucht ? <Trefferliste treffer={treffer} laedt={isFetching} /> : (
          <>
            <Regal />
            <Quellenregal />
            <Belegstufen />
          </>
        )}
      </div>
    </Rahmen>
  );
}

/** Was die drei Buchstaben an den Belegen heißen, und die Wege zu Methode und Quellenregister. */
function Belegstufen() {
  const { data: seiten = [] } = useSeiten();
  const weitere = seiten.filter((s) => s.slug !== "start").sort((a, b) => Number(b.slug === "methode") - Number(a.slug === "methode"));
  return (
    <section>
      <h2>So belegen wir</h2>
      <dl className="stufen">
        {(Object.keys(ERKLAERUNG) as Stufe[]).map((s) => (
          <div key={s}><dt><StufeAbzeichen stufe={s} /></dt><dd><b>{STUFE[s].label}</b> – {ERKLAERUNG[s]}</dd></div>
        ))}
      </dl>
      <nav className="nebenwege" aria-label="Mehr zur Bibliothek">
        <Link to="/intern/bibliothek/quellen">Quellenregister</Link>
        {weitere.map((s) => <Link key={s.slug} to={`/intern/bibliothek/seite/${s.slug}`}>{s.title}</Link>)}
      </nav>
    </section>
  );
}
