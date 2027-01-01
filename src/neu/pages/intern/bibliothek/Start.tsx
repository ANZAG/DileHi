import { useCallback } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Settings2 } from "lucide-react";
import { Rahmen, StufeAbzeichen, Text } from "@/components/bibliothek/Bausteine";
import { TeilenKnopf } from "@/components/bibliothek/Teilen";
import { useBibliotheksrechte, useKarten, useSeiten, useSuche, useThemen } from "@/hooks/useBibliothek";
import { STUFE, abschnitt, fuerLesende, offeneFragen, type Stufe } from "@/lib/bibliothek";
import { datumDe } from "@/lib/datum";
import { SUCHT_AB, Suchfeld, Trefferliste } from "@/neu/components/bibliothek/Nachschlagen";
import { Quellenregal, Regal } from "@/neu/components/bibliothek/Regal";
import { alsFrage } from "@/neu/hooks/useBuch";

const ERKLAERUNG: Record<Stufe, string> = {
  Q: "Quelle oder Literatur mit Fundstelle.",
  F: "Ein Autor schätzt es so ein, veröffentlicht.",
  A: "Analogie oder Rückschluss – kein Beleg für unsere Einheit selbst.",
};

/**
 * Einstieg in die Wissensbibliothek: die Suche, das Regal mit den Bänden,
 * darunter die meistgenutzten Quellen, offene Fragen, zuletzt Ergänztes und die
 * drei Belegstufen.
 *
 * Die Suche hat den Fokus nicht von selbst – auf dem Handy würde sonst sofort
 * die Tastatur das Regal verdecken.
 */
export default function BibliothekStart() {
  const { pflegen } = useBibliotheksrechte();
  const [params, setParams] = useSearchParams();
  const begriff = params.get("q") ?? "";
  const suche = useCallback((q: string) => setParams(q.trim() ? { q } : {}, { replace: true }), [setParams]);
  const sucht = begriff.trim().length >= SUCHT_AB;
  const { data: treffer = [], isFetching } = useSuche(begriff);
  const { data: seiten = [] } = useSeiten();
  const start = seiten.find((s) => s.slug === "start");
  // Nur der erste Absatz: Er sagt, wofür die Bibliothek da ist. Der Rest der
  // Seite „start“ erklärt die Belegstufen und steht unten als eigene Legende.
  const einleitung = start?.body?.split(/\n\s*\n/)[0]?.trim();

  return (
    <Rahmen
      krumen={[{ label: "Wissensbibliothek" }]}
      titel="Wissensbibliothek"
      aktion={pflegen && <TeilenKnopf />}
      weitere={pflegen ? [{ label: "Pflege", icon: Settings2, to: "/intern/verwaltung?reiter=bibliothek" }] : undefined}
    >
      <div className="bibliothek">
        <div className="suchzeile">
          <Suchfeld wert={begriff} onBegriff={suche} platzhalter="Stichwort, Wortlaut oder Kartennummer" laedt={isFetching} />
          {!!start?.frequent?.length && !sucht && (
            <p className="leise">
              Häufig gesucht:{" "}
              {start.frequent.map((w) => <button key={w} type="button" onClick={() => suche(w)}>{w}</button>)}
            </p>
          )}
        </div>
        {sucht ? <Trefferliste treffer={treffer} laedt={isFetching} /> : (
          <>
            <Regal />
            {einleitung && <Text inhalt={einleitung} lesetext className="wofuer" />}
            <Quellenregal />
            <Neues />
            <Belegstufen />
          </>
        )}
      </div>
    </Rahmen>
  );
}

/** Woran die Bibliothek gerade arbeitet: offene Fragen und die jüngsten Karten. */
function Neues() {
  const { data: themen = [] } = useThemen();
  const { data: karten = [] } = useKarten();
  const fragen = themen
    .flatMap((t) => offeneFragen(fuerLesende(abschnitt(t.body, "Offen"))).map((frage) => ({ frage, thema: t })))
    .slice(0, 5);
  const neu = [...karten].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 5);
  if (!fragen.length && !neu.length) return null;
  return (
    <div className="zwei-spalten">
      {fragen.length > 0 && (
        <section>
          <h2>Was wir noch nicht wissen</h2>
          <ul className="zeilen">
            {fragen.map(({ frage, thema }, i) => (
              <li key={i}><Link to={`/intern/bibliothek/thema/${thema.id}#offen`}><span>{alsFrage(frage)}</span><small>{thema.title}</small></Link></li>
            ))}
          </ul>
        </section>
      )}
      {neu.length > 0 && (
        <section>
          <h2>Zuletzt ergänzt</h2>
          <ul className="zeilen">
            {neu.map((k) => (
              <li key={k.id}><Link to={`/intern/bibliothek/karte/${k.id}`}><span>{k.statement}</span><small>{k.id}, {datumDe(k.updated_at)}</small></Link></li>
            ))}
          </ul>
        </section>
      )}
    </div>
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
