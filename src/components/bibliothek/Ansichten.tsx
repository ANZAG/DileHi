import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { KartenZeile, RechteAbzeichen, StatusAbzeichen, Text } from "@/components/bibliothek/Bausteine";
import { Quellenliste } from "@/components/bibliothek/Quellenliste";
import { useKarten, useQuellen, useTafeln, useThemen, useVerweise } from "@/hooks/useBibliothek";
import {
  BEREICHE, LAGE, STUFE, abschnitt, datierungText, fuerLesende, fuerRolle, offeneFragen,
  type Darstellung, type Karte, type Stufe, type Thema,
} from "@/lib/bibliothek";

/** Was es neben den Kapiteln zu einer Darstellung gibt, mit dem Wort in der Adresse. */
export const ANSICHTEN = [
  { id: "belege", label: "Belege", hinweis: "Alle Karten nach Sachbereich, mit Filter nach Belegstufe" },
  { id: "tafeln", label: "Bildtafeln", hinweis: "Fotos und Abbildungen mit Datierung" },
  { id: "quellen", label: "Quellen", hinweis: "Was die Karten dieser Darstellung zitieren" },
  { id: "offen", label: "Was wir noch nicht wissen", hinweis: "Offene Fragen und unfertige Karten" },
] as const;
export type Ansicht = (typeof ANSICHTEN)[number]["id"];

/**
 * Wie viel in jeder Ansicht einer Darstellung steht.
 *
 * @param themen Die Themenseiten dieser Darstellung.
 */
export function useAnzahl(id: string, themen: Thema[]): Record<Ansicht, number> {
  const { data: karten = [] } = useKarten(id);
  const { data: tafeln = [] } = useTafeln();
  const { data: verweise = [] } = useVerweise();
  return useMemo(() => {
    const eigene = new Set(karten.map((k) => k.id));
    const quellen = new Set(verweise.filter((v) => v.source_id && eigene.has(v.card_id)).map((v) => v.source_id));
    const offen = themen.reduce((n, t) => n + offeneFragen(fuerLesende(abschnitt(t.body, "Offen"))).length, 0);
    return {
      belege: karten.length,
      tafeln: tafeln.filter((t) => t.presentation_id === id).length,
      quellen: quellen.size,
      offen: offen + karten.filter((k) => k.status !== "checked").length,
    };
  }, [karten, tafeln, verweise, themen, id]);
}

/** Die Belegkarten in den neun Sachbereichen, mit Filter nach Stufe und Ebene. */
export function Belege({ d, rolle }: { d: Darstellung; rolle: string | null }) {
  const { data: karten = [] } = useKarten(d.id);
  const [stufe, setStufe] = useState<Stufe | null>(null);
  const [ebene, setEbene] = useState<string | null>(null);
  const gefiltert = karten.filter((k) =>
    (!stufe || k.grade === stufe) && (!ebene || k.level === ebene) && fuerRolle(k.roles, rolle)
  );
  const ebenenInGebrauch = d.levels.filter((l) => karten.some((k) => k.level === l));
  const knopf = (aktiv: boolean) =>
    `rounded border px-2.5 py-1 ${aktiv ? "bg-primary text-primary-foreground border-primary" : "bg-card hover:bg-muted"}`;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted-foreground">Stufe</span>
        {(["Q", "F", "A"] as Stufe[]).map((s) => (
          <button key={s} type="button" onClick={() => setStufe(stufe === s ? null : s)} aria-pressed={stufe === s} className={knopf(stufe === s)}>
            {STUFE[s].label}
          </button>
        ))}
        {ebenenInGebrauch.length > 1 && (
          <>
            <span className="ml-3 text-muted-foreground">Ebene</span>
            {ebenenInGebrauch.map((l) => (
              <button key={l} type="button" onClick={() => setEbene(ebene === l ? null : l)} aria-pressed={ebene === l} className={knopf(ebene === l)}>
                {l}
              </button>
            ))}
          </>
        )}
        {rolle && <span className="ml-3 text-xs text-muted-foreground">Karten nur für andere Rollen ausgeblendet.</span>}
      </div>

      <nav aria-label="Sachbereiche" className="mb-6 flex flex-wrap gap-1.5 text-sm">
        {BEREICHE.map((b) => {
          const n = gefiltert.filter((k) => k.area === b).length;
          return (
            <a key={b} href={`#bereich-${b}`} className={`rounded-full border px-3 py-1 ${n ? "bg-card hover:bg-muted" : "text-muted-foreground"}`}>
              {b} {d.areas[String(b)] ?? `Bereich ${b}`} <span className="text-muted-foreground">({n})</span>
            </a>
          );
        })}
      </nav>

      <div className="space-y-6">
        {BEREICHE.map((b) => {
          const liste = gefiltert.filter((k) => k.area === b);
          return (
            <section key={b} id={`bereich-${b}`} className="scroll-mt-20">
              <h2 className="mb-1 font-serif text-xl font-bold">
                <span className="mr-2 text-muted-foreground">{b}</span>{d.areas[String(b)] ?? `Bereich ${b}`}
              </h2>
              {liste.length === 0 ? (
                <p className="px-2 text-sm text-muted-foreground">Noch keine Karte{stufe || ebene ? " in dieser Auswahl" : ""}.</p>
              ) : (
                <ul className="divide-y rounded-lg border bg-card">{liste.map((k) => <KartenZeile key={k.id} karte={k} />)}</ul>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}

/** Die Bildtafeln einer Darstellung als Liste. */
export function Bildtafeln({ d }: { d: Darstellung }) {
  const { data: tafeln = [] } = useTafeln();
  const liste = tafeln.filter((t) => t.presentation_id === d.id);
  if (!liste.length) return <p className="text-muted-foreground">Noch keine Bildtafel.</p>;
  return (
    <ul className="divide-y rounded-lg border bg-card">
      {liste.map((t) => (
        <li key={t.id}>
          <Link to={`/intern/bibliothek/tafel/${t.id}`} className="block px-3 py-2.5 hover:bg-muted/60">
            <span className="block">{t.title}</span>
            <span className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="font-mono">{t.id}</span>
              {datierungText(t) && <span>{datierungText(t)}</span>}
              {t.situation && <span>{LAGE[t.situation] ?? t.situation}</span>}
              {t.shows.length > 0 && <span>zeigt {t.shows.length}</span>}
              <RechteAbzeichen rechte={t.rights_status} />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Die Quellen, die Karten dieser Darstellung zitieren. Das ganze Register steht unter „Quellen“. */
export function Quellen({ d }: { d: Darstellung }) {
  const { data: quellen = [] } = useQuellen();
  const { data: karten = [] } = useKarten(d.id);
  const { data: verweise = [] } = useVerweise();
  const zaehlung = useMemo(() => {
    const eigene = new Set(karten.map((k) => k.id));
    const m = new Map<string, number>();
    for (const v of verweise) if (v.source_id && eigene.has(v.card_id)) m.set(v.source_id, (m.get(v.source_id) ?? 0) + 1);
    return m;
  }, [karten, verweise]);
  const liste = quellen.filter((q) => zaehlung.has(q.id));
  return (
    <>
      <p className="mb-3 text-sm text-muted-foreground">
        Zitiert von Karten dieser Darstellung. Alle Quellen: <Link to="/intern/bibliothek/quellen" className="text-primary hover:underline">Quellenregister</Link>.
      </p>
      {!liste.length ? <p className="text-muted-foreground">Noch keine.</p> : (
        <Quellenliste quellen={liste} fundstellen={(q) => `${zaehlung.get(q.id)} Fundstellen`} />
      )}
    </>
  );
}

/** Was nicht belegt ist: die Abschnitte „Offen“ der Themenseiten, dann Karten, die noch nicht fertig sind. */
export function Offen({ d }: { d: Darstellung }) {
  const { data: themen = [] } = useThemen();
  const { data: karten = [] } = useKarten(d.id);
  const offen = themen
    .filter((t) => t.presentation_id === d.id)
    .map((t) => ({ t, text: abschnitt(t.body, "Offen") }))
    .filter((x): x is { t: typeof x.t; text: string } => !!x.text);
  const unfertig = karten.filter((k: Karte) => k.status !== "checked");
  return (
    <div className="space-y-6">
      <section>
        <h2 className="mb-2 font-serif text-xl font-bold">Aus den Themenseiten</h2>
        {!offen.length ? <p className="text-sm text-muted-foreground">Keine Themenseite nennt etwas Offenes.</p> : (
          <ul className="space-y-3">
            {offen.map(({ t, text }) => (
              <li key={t.id} className="rounded-lg border bg-card p-3">
                <Link to={`/intern/bibliothek/thema/${t.id}`} className="font-medium text-primary hover:underline">{t.title}</Link>
                <span className="ml-2 text-xs text-muted-foreground">Kapitel {t.chapter}</span>
                <Text inhalt={text} />
              </li>
            ))}
          </ul>
        )}
      </section>
      <section>
        <h2 className="mb-2 font-serif text-xl font-bold">Karten, die noch nicht fertig sind</h2>
        {!unfertig.length ? <p className="text-sm text-muted-foreground">Alle geprüft.</p> : (
          <ul className="divide-y rounded-lg border bg-card text-sm">
            {unfertig.map((k) => (
              <li key={k.id} className="flex items-center gap-2 px-3 py-2">
                <Link to={`/intern/bibliothek/karte/${k.id}`} className="font-mono text-primary hover:underline">{k.id}</Link>
                <StatusAbzeichen status={k.status} />
                <span className="truncate text-muted-foreground">{k.statement}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
