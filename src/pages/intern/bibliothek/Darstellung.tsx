import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { KartenZeile, Rahmen, RechteAbzeichen, StatusAbzeichen, Text } from "@/components/bibliothek/Bausteine";
import { Kapiteluebersicht, RollenWahl, datierungText } from "@/components/bibliothek/Themen";
import {
  useBibliotheksrechte, useBildAdresse, useDarstellungen, useEntwuerfeZeigen, useGewaehlteRolle, useKarten, useQuellen, useTafeln, useThemen, useVerweise,
  type Darstellung, type Karte, type Thema,
} from "@/hooks/useBibliothek";
import {
  BEREICHE, KAPITEL_AUSRUESTUNG, LAGE, STUFE, abschnitt, darstellungsText, fuerLesende, fuerRolle, kapitelDer, kartenZahl, offeneFragen,
  sichtbareEinleitung, type Stufe,
} from "@/lib/bibliothek";

const ANSICHTEN = [
  { id: "belege", label: "Belege", hinweis: "Alle Karten nach Sachbereich, mit Filter nach Belegstufe" },
  { id: "tafeln", label: "Bildtafeln", hinweis: "Fotos und Abbildungen mit Datierung" },
  { id: "quellen", label: "Quellen", hinweis: "Was die Karten dieser Darstellung zitieren" },
  { id: "offen", label: "Was wir noch nicht wissen", hinweis: "Offene Fragen und unfertige Karten" },
] as const;
type Ansicht = (typeof ANSICHTEN)[number]["id"];

/**
 * Eine Darstellung als Kapitelbuch: Kopf mit Bild und Beschreibung, die
 * Rollenwahl, dann die zehn Kapitel als Inhaltsverzeichnis. Belege,
 * Bildtafeln, Quellen und Offenes sind eigene Ansichten, erreichbar über
 * Verweise mit ihrer Anzahl – nicht als gleichrangige Reiter, die den
 * Einstieg zerfasern.
 *
 * Die Ansicht steht in der Adresse (`?reiter=`, damit alte Verweise
 * weiter tragen): „Zurück“ führt aus den Belegen wieder ins Buch.
 */
export default function BibliothekDarstellung() {
  const { darstellung: id } = useParams();
  const { hash } = useLocation();
  const [params] = useSearchParams();
  const ansicht = ANSICHTEN.find((a) => a.id === params.get("reiter"))?.id as Ansicht | undefined;
  const { data: darstellungen = [], isLoading } = useDarstellungen();
  const { data: themen = [] } = useThemen();
  const [rolle, waehlen] = useGewaehlteRolle(id);
  const { pflegen } = useBibliotheksrechte();
  const [entwuerfe, entwuerfeSetzen] = useEntwuerfeZeigen();
  const d = darstellungen.find((x) => x.id === id);
  const text = useMemo(() => darstellungsText(d?.body), [d?.body]);

  // Ein Sprung zu „#kapitel-8“ oder „#bereich-3“ kommt vor den Daten an.
  useEffect(() => {
    if (!hash || !d) return;
    const t = setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView(), 50);
    return () => clearTimeout(t);
  }, [hash, d, ansicht]);

  if (isLoading) return <Rahmen titel="Wissensbibliothek"><Loader2 className="animate-spin" /></Rahmen>;
  if (!d) {
    return (
      <Rahmen krumen={[{ label: "Wissensbibliothek", to: "/intern/bibliothek" }]} titel="Darstellung nicht gefunden">
        <p className="text-muted-foreground">Eine Darstellung „{id}“ gibt es nicht.</p>
      </Rahmen>
    );
  }
  const eigene = themen.filter((t) => t.presentation_id === d.id);
  const krumeBuch = { label: d.id, to: `/intern/bibliothek/${d.id}` };
  const kapitel = kapitelDer(d.chapters);

  if (ansicht) {
    const a = ANSICHTEN.find((x) => x.id === ansicht)!;
    return (
      <Rahmen
        krumen={[{ label: "Wissensbibliothek", to: "/intern/bibliothek" }, krumeBuch, { label: a.label }]}
        titel={a.label}
        untertitel={d.title}
      >
        {ansicht === "belege" && <Belege d={d} rolle={rolle} />}
        {ansicht === "tafeln" && <Bildtafeln d={d} />}
        {ansicht === "quellen" && <Quellen d={d} />}
        {ansicht === "offen" && <Offen d={d} />}
      </Rahmen>
    );
  }

  return (
    <Rahmen
      krumen={[{ label: "Wissensbibliothek", to: "/intern/bibliothek" }, { label: d.id }]}
      titel={d.title}
      untertitel={[d.epoch, d.period].filter(Boolean).join(" · ")}
    >
      <Buchkopf d={d} beschreibung={text.beschreibung} themen={eigene.length} />
      <div className="mb-8">
        <RollenWahl
          darstellung={d}
          rolle={rolle}
          waehlen={waehlen}
          zusatz={eigene.some((t) => t.chapter === KAPITEL_AUSRUESTUNG) && (
            <a href={`#kapitel-${KAPITEL_AUSRUESTUNG}`} className="text-sm text-primary hover:underline">Von Kopf bis Fuß</a>
          )}
        />
      </div>
      {pflegen && text.einleitungen.size > 0 && (
        <div className="mb-3 flex items-center gap-2 text-sm text-muted-foreground">
          <Switch id="entwuerfe" checked={entwuerfe} onCheckedChange={entwuerfeSetzen} />
          <Label htmlFor="entwuerfe" className="font-normal">Entwürfe zeigen – Einleitungen von Kapiteln, die noch nicht bereit sind</Label>
        </div>
      )}
      <Kapiteluebersicht
        kapitel={kapitel}
        themen={eigene}
        rolle={rolle}
        mitStand={pflegen}
        einleitungen={new Map(kapitel.map((k) => [k.nr, sichtbareEinleitung(text.einleitungen.get(k.nr), k.status, { entwuerfe, pflegen })]))}
      />
      <Weiterfuehrend d={d} themen={eigene} />
    </Rahmen>
  );
}

/**
 * Bild und Beschreibung der Darstellung. Die Beschreibung ist nach vier
 * Zeilen gekürzt: Wer zum ersten Mal kommt, liest sie; wer wiederkommt,
 * will zu den Kapiteln.
 */
function Buchkopf({ d, beschreibung, themen }: { d: Darstellung; beschreibung: string | null; themen: number }) {
  const [ganz, setGanz] = useState(false);
  const { data: karten = [] } = useKarten(d.id);
  const adresse = useBildAdresse(d.image || null);
  const src = adresse?.preview ?? adresse?.full;
  return (
    <div className={`mb-6 grid gap-5 ${d.image ? "sm:grid-cols-[minmax(0,1fr)_14rem]" : ""}`}>
      <div className="min-w-0">
        {beschreibung && (
          <>
            <div id="beschreibung" className={ganz ? "" : "line-clamp-4"}>
              <Text inhalt={beschreibung} lesetext />
            </div>
            <button
              type="button"
              onClick={() => setGanz(!ganz)}
              aria-expanded={ganz}
              aria-controls="beschreibung"
              className="mt-1 text-sm text-primary hover:underline"
            >
              {ganz ? "Weniger anzeigen" : "Ganze Beschreibung lesen"}
            </button>
          </>
        )}
        <p className="mt-3 text-sm text-muted-foreground">
          {themen} {themen === 1 ? "Themenseite" : "Themenseiten"} · {kartenZahl(karten.length)}
        </p>
      </div>
      {d.image && (
        <div className="order-first aspect-[4/3] overflow-hidden rounded-lg bg-muted/40 sm:order-none">
          {src && <img src={src} alt="" className="h-full w-full object-cover" decoding="async" />}
        </div>
      )}
    </div>
  );
}

/** Nach den Kapiteln: die übrigen Ansichten mit ihrer Anzahl, dann die ersten offenen Fragen. */
function Weiterfuehrend({ d, themen }: { d: Darstellung; themen: Thema[] }) {
  const { data: karten = [] } = useKarten(d.id);
  const { data: tafeln = [] } = useTafeln();
  const { data: verweise = [] } = useVerweise();
  const anzahl: Record<Ansicht, number> = useMemo(() => {
    const eigene = new Set(karten.map((k) => k.id));
    const quellen = new Set(verweise.filter((v) => v.source_id && eigene.has(v.card_id)).map((v) => v.source_id));
    const offen = themen.reduce((n, t) => n + offeneFragen(fuerLesende(abschnitt(t.body, "Offen"))).length, 0);
    return {
      belege: karten.length,
      tafeln: tafeln.filter((t) => t.presentation_id === d.id).length,
      quellen: quellen.size,
      offen: offen + karten.filter((k) => k.status !== "checked").length,
    };
  }, [karten, tafeln, verweise, themen, d.id]);
  const fragen = themen
    .flatMap((t) => offeneFragen(fuerLesende(abschnitt(t.body, "Offen"))).map((f) => ({ frage: f, thema: t })))
    .slice(0, 4);

  return (
    <div className="mt-4 space-y-8 border-t pt-6">
      <nav aria-label="Weitere Ansichten">
        <ul className="grid gap-3 sm:grid-cols-2">
          {ANSICHTEN.map((a) => (
            <li key={a.id}>
              <Link
                to={{ search: `?reiter=${a.id}` }}
                className="flex h-full items-center justify-between gap-3 rounded-lg border bg-card px-4 py-3 hover:border-primary/50"
              >
                <span className="min-w-0">
                  <span className="block font-semibold">{a.label}</span>
                  <span className="block text-sm text-muted-foreground">{a.hinweis}</span>
                </span>
                <span className="shrink-0 text-lg font-semibold tabular-nums text-muted-foreground">{anzahl[a.id]}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {fragen.length > 0 && (
        <section>
          <h2 className="mb-2 font-serif text-xl font-bold">Was wir noch nicht wissen</h2>
          <ul className="divide-y border-y">
            {fragen.map(({ frage, thema }, i) => (
              <li key={i} className="py-2">
                <Link to={`/intern/bibliothek/thema/${thema.id}#offen`} className="line-clamp-2 hover:underline">{frage.replace(/[*_`]/g, "")}</Link>
                <span className="text-xs text-muted-foreground">{thema.title}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** Die Belegkarten in den neun Sachbereichen, mit Filter nach Stufe und Ebene. */
function Belege({ d, rolle }: { d: Darstellung; rolle: string | null }) {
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

function Bildtafeln({ d }: { d: Darstellung }) {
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
function Quellen({ d }: { d: Darstellung }) {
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
        <ul className="divide-y rounded-lg border bg-card">
          {liste.map((q) => (
            <li key={q.id}>
              <Link to={`/intern/bibliothek/quelle/${q.id}`} className="block px-3 py-2.5 hover:bg-muted/60">
                <span className="block">{q.title}</span>
                <span className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  {[q.kind, q.year].filter(Boolean).join(", ")}
                  <span className="font-mono">{q.id}</span>
                  <RechteAbzeichen rechte={q.rights_status} />
                  <span>{zaehlung.get(q.id)} Fundstellen</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** Was nicht belegt ist: die Abschnitte „Offen“ der Themenseiten, dann Karten, die noch nicht fertig sind. */
function Offen({ d }: { d: Darstellung }) {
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
