import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { ChevronLeft, ChevronRight, Info, Loader2 } from "lucide-react";
import { KartenZeile, Rahmen, Text } from "@/components/bibliothek/Bausteine";
import { Gliederungsbaum, RahmenTabelle, Unterseiten, Zaehltabelle } from "@/components/bibliothek/Themen";
import {
  useBibliotheksrechte, useBilder, useDarstellungen, useGewaehlteRolle, useKarten, useKartennummern, useTafeln, useThemen,
} from "@/hooks/useBibliothek";
import { useAnGemerkterStelle } from "@/hooks/useLesestelle";
import {
  KAPITEL_AUSRUESTUNG, LAGE, STUFE, abschnitte, datierungText, fuerLesende, fuerRolle, kapitelDer, modelleVon,
  offeneFragen, themenBaum, type Abschnitt, type Bild, type Stufe, type ThemaImBaum, type Karte, type Thema,
} from "@/lib/bibliothek";
import { datumDe } from "@/lib/datum";

const datum = (iso: string | null) => (iso ? datumDe(iso) : null);

/** Die Kette der Elternseiten, von oben nach unten. Ein Kreis bricht ab. */
function elternKette(themen: Thema[], t: Thema): Thema[] {
  const kette: Thema[] = [];
  let id = t.parent_id;
  while (id && kette.length < 10) {
    const e = themen.find((x) => x.id === id);
    if (!e || kette.includes(e) || e.id === t.id) break;
    kette.unshift(e);
    id = e.parent_id;
  }
  return kette;
}

/** Die Themenseiten eines Kapitels in Lesereihenfolge: jede Seite, dann ihre Unterseiten. */
function leseFolge(baum: ThemaImBaum<Thema>[]): Thema[] {
  return baum.flatMap((k) => [k.thema, ...leseFolge(k.kinder)]);
}

/**
 * Der Abschnitt, der gerade gelesen wird: der oberste, dessen Überschrift das
 * obere Drittel des Fensters erreicht hat.
 */
function useAktiverAbschnitt(anker: string[]): string | null {
  const [aktiv, setAktiv] = useState<string | null>(null);
  const schluessel = anker.join("|");
  useEffect(() => {
    const ziele = anker.map((a) => document.getElementById(a)).filter((e): e is HTMLElement => !!e);
    if (!ziele.length || typeof IntersectionObserver === "undefined") return;
    const sichtbar = new Set<string>();
    const beobachter = new IntersectionObserver(
      (eintraege) => {
        for (const e of eintraege) {
          if (e.isIntersecting) sichtbar.add(e.target.id);
          else sichtbar.delete(e.target.id);
        }
        const erster = anker.find((a) => sichtbar.has(a));
        if (erster) setAktiv(erster);
      },
      { rootMargin: "0px 0px -66% 0px" }
    );
    ziele.forEach((z) => beobachter.observe(z));
    return () => beobachter.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schluessel]);
  return aktiv;
}

/**
 * Eine Themenseite. Reihenfolge nach Z0: erst die Antwort
 * (Kurzantwort, der eingeklappte Hintergrund, unsere Darstellung), dann die
 * Erklärung (Quellen), dann der Befund, dann was offen ist und die Belege.
 *
 * Kästen nur dort, wo etwas für sich steht: Kurzantwort, unsere Darstellung,
 * jede offene Frage, die Belegliste. Alles andere ist ruhiger Text.
 */
export default function BibliothekThema() {
  const { id } = useParams();
  const { data: themen = [], isLoading } = useThemen();
  const { data: darstellungen = [] } = useDarstellungen();
  const { data: karten = [] } = useKarten();
  const { data: tafeln = [] } = useTafeln();
  const { data: bilder = new Map<string, Bild>() } = useBilder();
  const thema = themen.find((t) => t.id === id);
  const [rolle] = useGewaehlteRolle(thema?.presentation_id);
  const { hash } = useLocation();
  const anStelle = useAnGemerkterStelle();
  const { pflegen } = useBibliotheksrechte();
  const [nummernZeigen, nummernSetzen] = useKartennummern();

  // Ein Sprung zu „#offen“ (von der Startseite) kommt vor den Daten an.
  useEffect(() => {
    if (!hash || !thema || anStelle) return;
    const t = setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView(), 50);
    return () => clearTimeout(t);
  }, [hash, thema, anStelle]);
  const [stufenFilter, setStufenFilter] = useState<Stufe | null>(null);
  const stufeVon = useMemo(() => {
    const m = new Map(karten.map((k) => [k.id, k.grade]));
    return (k: string) => m.get(k);
  }, [karten]);

  const krumen = [{ label: "Wissensbibliothek", to: "/intern/bibliothek" }];
  if (isLoading) return <Rahmen krumen={krumen} titel="Themenseite"><Loader2 className="animate-spin" /></Rahmen>;
  if (!thema) {
    return (
      <Rahmen krumen={krumen} titel="Themenseite nicht gefunden">
        <p className="text-muted-foreground">Eine Themenseite „{id}“ gibt es nicht – vielleicht liegt sie noch im Entwurfsordner.</p>
      </Rahmen>
    );
  }

  const d = darstellungen.find((x) => x.id === thema.presentation_id);
  const kapitel = kapitelDer(d?.chapters).find((k) => k.nr === thema.chapter);
  const kette = elternKette(themen, thema);
  const mitRolle = thema.chapter === KAPITEL_AUSRUESTUNG;
  const rollenName = (r: string) => d?.roles.find((x) => x.id === r)?.titel ?? r;

  const teile = abschnitte(thema.body);
  const teil = (name: Abschnitt["name"]) => teile.find((a) => a.name === name)?.text || null;
  const kurz = teil("Kurzantwort");
  const hintergrund = teil("Historischer Hintergrund");
  const darstellungText = teil("Unsere Darstellung");
  const quellen = teil("Quellen");
  const befund = teil("Befund");
  const offen = teil("Offen");
  const arbeitsliste = pflegen ? teil("Arbeitsliste") : null;
  const uebrige = teile.filter((a) => !a.name && (a.titel || a.text));
  const zeigtHier = tafeln.filter((t) => t.shows.some((z) => z.thema === thema.id));
  const rahmen = thema.frame ?? [];

  // Belege: erst in der Reihenfolge von `karten`, dann die, die über `thema` zeigen.
  const genannt = thema.cards.map((c) => karten.find((k) => k.id === c)).filter((k): k is Karte => !!k);
  const zeigend = karten.filter((k) => k.topics.includes(thema.id) && !thema.cards.includes(k.id));
  const sichtbar = (l: Karte[]) => (mitRolle ? l.filter((k) => fuerRolle(k.roles, rolle)) : l);
  const alleBelege = [...sichtbar(genannt), ...sichtbar(zeigend)];
  const gefiltert = (l: Karte[]) => (stufenFilter ? l.filter((k) => k.grade === stufenFilter) : l);
  const zaehl = (s: Stufe) => alleBelege.filter((k) => k.grade === s).length;
  const tafelIds = [...new Set([...thema.plates, ...zeigtHier.map((t) => t.id)])];
  const tafelListe = tafelIds.map((t) => tafeln.find((x) => x.id === t)).filter((t): t is NonNullable<typeof t> => !!t);

  const navigation = [
    kurz && ["kurz", "Kurzantwort"],
    thema.tree?.length && ["gliederung", "Gliederung"],
    (rahmen.length || darstellungText) && ["darstellung", "Unsere Darstellung"],
    quellen && ["quellen", "Was die Quellen sagen"],
    (befund || zeigtHier.length) && ["befund", "Was Bilder und Funde zeigen"],
    offen && ["offen", "Was wir noch nicht wissen"],
    (alleBelege.length || tafelListe.length) && ["belege", "Belege"],
  ].filter(Boolean) as [string, string][];

  const h2 = "font-serif text-2xl font-bold leading-tight";
  const folge = leseFolge(themenBaum(themen.filter((t) => t.presentation_id === thema.presentation_id), thema.chapter))
    .filter((t) => !mitRolle || fuerRolle(t.roles, rolle));
  const stelle = folge.findIndex((t) => t.id === thema.id);
  const vorige = stelle > 0 ? folge[stelle - 1] : null;
  const naechste = stelle >= 0 && stelle < folge.length - 1 ? folge[stelle + 1] : null;

  return (
    <Rahmen
      krumen={[
        ...krumen,
        { label: thema.presentation_id, to: `/intern/bibliothek/${thema.presentation_id}` },
        { label: `${thema.chapter} ${kapitel?.titel ?? ""}`.trim(), to: `/intern/bibliothek/${thema.presentation_id}#kapitel-${thema.chapter}` },
        ...kette.map((e) => ({ label: e.title, to: `/intern/bibliothek/thema/${e.id}` })),
        { label: thema.title },
      ]}
      titel={thema.title}
      untertitel={[
        `Kapitel ${thema.chapter}${kapitel ? ` · ${kapitel.titel}` : ""}`,
        thema.grp,
        mitRolle && thema.roles.length ? `gilt für ${thema.roles.map(rollenName).join(", ")}` : null,
      ].filter(Boolean).join(" · ")}
    >
      {navigation.length > 2 && (
        <nav aria-label="Abschnitte" className="sticky top-0 z-10 -mx-4 mb-6 flex gap-1 overflow-x-auto border-b bg-background px-4 text-sm lg:hidden">
          {navigation.map(([anker, label]) => (
            <a key={anker} href={`#${anker}`} className="whitespace-nowrap px-2 py-2 text-muted-foreground hover:text-foreground">{label}</a>
          ))}
        </nav>
      )}

      <div className="lg:grid lg:grid-cols-[minmax(0,48rem)_13rem] lg:gap-12">
      <div className="min-w-0 space-y-10">
        {mitRolle && rolle && !fuerRolle(thema.roles, rolle) && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Info size={15} /> Diese Seite gilt nicht für „{rollenName(rolle)}“.
          </p>
        )}

        {(kurz || hintergrund) && (
          <div className="space-y-3">
            {kurz && (
              <section id="kurz" aria-label="Kurzantwort" className="scroll-mt-14 rounded-lg border bg-card p-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Kurzantwort</p>
                <Text inhalt={kurz} lesetext className="mt-1 max-w-none text-[1.0625rem] leading-relaxed" />
              </section>
            )}
            {hintergrund && (
              <details className="group">
                <summary className="flex cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground">
                  <ChevronRight size={16} className="transition-transform group-open:rotate-90" aria-hidden />
                  Historischer Hintergrund
                </summary>
                <Text inhalt={hintergrund} lesetext className="mt-2 pl-6" />
              </details>
            )}
          </div>
        )}

        {!!thema.tree?.length && (
          <section aria-labelledby="gliederung">
            <h2 id="gliederung" className={`${h2} scroll-mt-14`}>Gliederung</h2>
            <Gliederungsbaum baum={thema.tree} />
          </section>
        )}

        {(rahmen.length > 0 || darstellungText) && (
          <section id="darstellung" aria-labelledby="darstellung-t" className="scroll-mt-14 rounded-lg border border-foreground/20 bg-background p-5">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="darstellung-t" className={h2}>Unsere Darstellung</h2>
              {mitRolle && (
                <Link to={`/intern/bibliothek/${thema.presentation_id}/pruefliste`} className="text-sm font-semibold text-primary hover:underline">
                  In der Prüfliste →
                </Link>
              )}
            </div>
            {rahmen.length > 0 && <RahmenTabelle rahmen={rahmen} rolle={mitRolle ? rolle : null} stufeVon={stufeVon} />}
            {darstellungText && <Text inhalt={darstellungText} lesetext className={rahmen.length ? "mt-3" : ""} />}
          </section>
        )}

        {quellen && (
          <section id="quellen" aria-labelledby="quellen-t" className="scroll-mt-14">
            <h2 id="quellen-t" className={h2}>Was die Quellen sagen</h2>
            <Text inhalt={quellen} lesetext className="mt-2" />
          </section>
        )}

        {(befund || zeigtHier.length > 0) && (
          <section id="befund" aria-labelledby="befund-t" className="scroll-mt-14">
            <h2 id="befund-t" className={h2}>Was Bilder und Funde zeigen</h2>
            {zeigtHier.length > 0 && <Zaehltabelle thema={thema.id} tafeln={tafeln} darstellung={d} />}
            <Text inhalt={befund} lesetext className="mt-2" />
          </section>
        )}

        {uebrige.map((a, i) => (
          <section key={`u-${i}`}>
            {a.titel && <h2 className={h2}>{a.titel}</h2>}
            <Text inhalt={a.text} lesetext className="mt-2" />
          </section>
        ))}

        {offen && (
          <section id="offen" aria-labelledby="offen-t" className="scroll-mt-14">
            <h2 id="offen-t" className={h2}>Was wir noch nicht wissen</h2>
            <ul className="mt-3 space-y-2">
              {offeneFragen(fuerLesende(offen)).map((f, i) => (
                <li key={i} className="rounded-lg border bg-card px-4 py-3"><Text inhalt={f} lesetext className="max-w-none prose-p:my-0" /></li>
              ))}
            </ul>
          </section>
        )}

        {arbeitsliste && (
          <details className="rounded-lg border border-dashed p-4">
            <summary className="cursor-pointer text-sm font-medium text-muted-foreground">
              Arbeitsliste ({offeneFragen(arbeitsliste).length}) – nur für Pflegende sichtbar
            </summary>
            <Text inhalt={arbeitsliste} className="mt-2" />
          </details>
        )}

        <Unterseiten themen={themen} id={thema.id} rolle={rolle} mitRolle={mitRolle} />

        {(alleBelege.length > 0 || tafelListe.length > 0) && (
          <section id="belege" aria-labelledby="belege-t" className="scroll-mt-14">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="belege-t" className={h2}>Belege</h2>
              {alleBelege.length > 0 && (
                <p className="text-sm text-muted-foreground" role="group" aria-label="Nach Belegstufe filtern">
                  {[null, "Q", "F", "A"].filter((s) => !s || zaehl(s as Stufe)).map((s, i) => (
                    <span key={s ?? "alle"}>
                      {i > 0 && " · "}
                      <button
                        type="button"
                        aria-pressed={stufenFilter === s}
                        onClick={() => setStufenFilter(s as Stufe | null)}
                        className={stufenFilter === s ? "font-semibold text-foreground" : "underline underline-offset-2 hover:text-foreground"}
                      >
                        {s ? `${STUFE[s as Stufe].label} ${zaehl(s as Stufe)}` : `Alle ${alleBelege.length}`}
                      </button>
                    </span>
                  ))}
                </p>
              )}
            </div>
            {gefiltert(sichtbar(genannt)).length > 0 && (
              <ul className="mt-3 divide-y rounded-lg border bg-card">{gefiltert(sichtbar(genannt)).map((k) => <KartenZeile key={k.id} karte={k} />)}</ul>
            )}
            {gefiltert(sichtbar(zeigend)).length > 0 && (
              <>
                <h3 className="mb-1 mt-4 text-sm font-semibold text-muted-foreground">Weitere Karten zu diesem Thema</h3>
                <ul className="divide-y rounded-lg border bg-card">{gefiltert(sichtbar(zeigend)).map((k) => <KartenZeile key={k.id} karte={k} />)}</ul>
              </>
            )}
            {thema.cards.length > genannt.length && (
              <p className="mt-1 text-xs text-muted-foreground">
                Noch nicht in der Bibliothek: {thema.cards.filter((c) => !karten.some((k) => k.id === c)).join(", ")}
              </p>
            )}
            {tafelListe.length > 0 && (
              <>
                <h3 className="mb-1 mt-5 text-sm font-semibold text-muted-foreground">Bildtafeln</h3>
                <ul className="divide-y border-y text-sm">
                  {tafelListe.map((t) => (
                    <li key={t.id}>
                      <Link to={`/intern/bibliothek/tafel/${t.id}`} className="block py-2 hover:bg-muted/60">
                        <span className="block">{t.title}</span>
                        <span className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                          {datierungText(t) && <span>{datierungText(t)}</span>}
                          {t.situation && <span>{LAGE[t.situation] ?? t.situation}</span>}
                          {modelleVon(t, bilder).length > 0 && <span>mit 3D-Modell</span>}
                          <span className="font-mono opacity-70">{t.id}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        )}

        <nav aria-label="Im Kapitel weiterlesen" className="grid gap-3 border-t pt-5 sm:grid-cols-2">
          {vorige ? (
            <Link to={`/intern/bibliothek/thema/${vorige.id}`} className="group rounded-lg border bg-card p-3 hover:border-primary/50">
              <span className="flex items-center gap-1 text-xs text-muted-foreground"><ChevronLeft size={14} aria-hidden /> Vorige Seite</span>
              <span className="mt-0.5 block font-medium leading-snug group-hover:underline">{vorige.title}</span>
            </Link>
          ) : <span className="hidden sm:block" />}
          {naechste ? (
            <Link to={`/intern/bibliothek/thema/${naechste.id}`} className="group rounded-lg border bg-card p-3 text-right hover:border-primary/50">
              <span className="flex items-center justify-end gap-1 text-xs text-muted-foreground">Nächste Seite <ChevronRight size={14} aria-hidden /></span>
              <span className="mt-0.5 block font-medium leading-snug group-hover:underline">{naechste.title}</span>
            </Link>
          ) : (
            <Link to={`/intern/bibliothek/${thema.presentation_id}#kapitel-${thema.chapter}`} className="group rounded-lg border bg-card p-3 text-right hover:border-primary/50">
              <span className="block text-xs text-muted-foreground">Ende des Kapitels</span>
              <span className="mt-0.5 block font-medium leading-snug group-hover:underline">Zurück zum Inhaltsverzeichnis</span>
            </Link>
          )}
        </nav>
        {(pflegen || thema.as_of) && (
          <p className="text-xs text-muted-foreground">
            {pflegen && <span className="font-mono">{thema.id}</span>}
            {pflegen && thema.as_of && " · "}
            {thema.as_of && <>Stand {datum(thema.as_of)}</>}
          </p>
        )}
      </div>
      <Inhaltsverzeichnis
        navigation={navigation}
        nummernZeigen={nummernZeigen}
        nummernSetzen={nummernSetzen}
        hatBelege={alleBelege.length > 0}
      />
      </div>
    </Rahmen>
  );
}

/**
 * Das mitlaufende Inhaltsverzeichnis auf breiten Bildschirmen: markiert den
 * Abschnitt, der gerade gelesen wird. Darunter der Schalter für die
 * Kartennummern – wer am Stand Nummern nennen will, braucht sie im Text.
 */
function Inhaltsverzeichnis({ navigation, nummernZeigen, nummernSetzen, hatBelege }: {
  navigation: [string, string][];
  nummernZeigen: boolean;
  nummernSetzen: (zeigen: boolean) => void;
  hatBelege: boolean;
}) {
  const aktiv = useAktiverAbschnitt(navigation.map(([anker]) => anker)) ?? navigation[0]?.[0];
  return (
    <aside className="hidden lg:block">
      <div className="sticky top-20 space-y-5">
        {navigation.length > 1 && (
          <nav aria-label="Auf dieser Seite">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Auf dieser Seite</p>
            <ul className="space-y-0.5 border-l text-sm">
              {navigation.map(([anker, label]) => (
                <li key={anker}>
                  <a
                    href={`#${anker}`}
                    aria-current={aktiv === anker ? "location" : undefined}
                    className={`-ml-px block border-l-2 py-1 pl-3 ${
                      aktiv === anker ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}
        {hatBelege && (
          <label className="flex cursor-pointer items-start gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={nummernZeigen}
              onChange={(e) => nummernSetzen(e.target.checked)}
              className="mt-0.5"
            />
            <span>Kartennummern im Text zeigen</span>
          </label>
        )}
      </div>
    </aside>
  );
}
