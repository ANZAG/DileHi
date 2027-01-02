import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { KartenZeile, Rahmen, Text } from "@/components/bibliothek/Bausteine";
import { Gliederungsbaum, RahmenTabelle, Zaehltabelle } from "@/components/bibliothek/Themen";
import { ZurLesestelle } from "@/components/bibliothek/ZurLesestelle";
import { Checkbox } from "@/components/ui/checkbox";
import { Ladekreis } from "@/components/ui/ladekreis";
import { useAdressenVoraus, useBibliotheksrechte, useBilder, useGewaehlteRolle, useKarten, useKartennummern, useTafeln, useThemen } from "@/hooks/useBibliothek";
import { useRueckweg } from "@/hooks/useLesestelle";
import {
  KAPITEL_AUSRUESTUNG, STUFE, abschnitte, datierungText, fuerLesende, fuerRolle, offeneFragen,
  type Abschnitt, type Karte, type Stufe, type Tafel, type Thema,
} from "@/lib/bibliothek";
import { datumDe } from "@/lib/datum";
import { Abbildung } from "@/neu/components/bibliothek/Abbildung";
import { Seitengruppe, Unterseiten } from "@/neu/components/bibliothek/Seitengruppe";
import { bildstellen, tafelnVon, useBuch, useLesezeichen, useSprungziel } from "@/neu/hooks/useBuch";

const REGAL = { label: "Wissensbibliothek", to: "/intern/bibliothek" };

/** So viele Bilder stehen neben dem Text; die übrigen nennt die Liste am Ende. */
const BILDER_AM_RAND = 4;

/**
 * Eine Themenseite als Buchseite: oben die Kurzantwort mit dem ersten Bild,
 * dann der Text mit Bildern am Rand, darin abgesetzt unsere Darstellung. Die
 * Belege stehen zugeklappt am Ende, damit Lesetext und Nachweis nicht
 * gleichzeitig um Aufmerksamkeit werben.
 */
export default function BibliothekThema() {
  const { id } = useParams();
  const { hash } = useLocation();
  const rueckweg = useRueckweg();
  const { data: themen = [], isLoading } = useThemen();
  const { data: karten = [] } = useKarten();
  const { data: tafeln = [] } = useTafeln();
  const { data: bilder } = useBilder();
  const { pflegen } = useBibliotheksrechte();
  const thema = themen.find((t) => t.id === id);
  const { band, kapitel: alleKapitel } = useBuch(thema?.presentation_id);
  const [rolle] = useGewaehlteRolle(thema?.presentation_id);
  const [, merkeLesezeichen] = useLesezeichen(thema?.presentation_id);
  const gelesen = thema?.id;

  useEffect(() => {
    if (gelesen) merkeLesezeichen(gelesen);
    // merkeLesezeichen ist bei jedem Zeichnen neu; es zählt nur die Seite.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gelesen]);

  useSprungziel(!!gelesen);

  const stufeVon = useMemo(() => {
    const stufen = new Map(karten.map((k) => [k.id, k.grade]));
    return (k: string) => stufen.get(k);
  }, [karten]);

  if (isLoading) return <Ladekreis />;
  if (!thema) {
    return (
      <Rahmen krumen={[REGAL]} titel="Themenseite nicht gefunden">
        <p className="leise">Eine Themenseite „{id}“ gibt es nicht – vielleicht liegt sie noch im Entwurfsordner.</p>
      </Rahmen>
    );
  }

  const kapitel = alleKapitel.find((k) => k.nr === thema.chapter);
  const mitRolle = thema.chapter === KAPITEL_AUSRUESTUNG;
  const rollenName = (r: string) => band?.roles.find((x) => x.id === r)?.titel ?? r;
  const ueberblick = themen.find((t) => t.id === thema.parent_id) ?? thema;
  const unterseiten = (kapitel?.themen ?? []).filter((t) =>
    t.parent_id === ueberblick.id && (t.id === thema.id || !mitRolle || fuerRolle(t.roles, rolle)));

  const teile = abschnitte(thema.body);
  const teil = (name: Abschnitt["name"]) => teile.find((a) => a.name === name)?.text || null;
  const kurz = teil("Kurzantwort") ?? thema.summary;
  const hintergrund = teil("Historischer Hintergrund");
  const darstellung = teil("Unsere Darstellung");
  const quellen = teil("Quellen");
  const befund = teil("Befund");
  const offen = teil("Offen");
  const arbeitsliste = pflegen ? teil("Arbeitsliste") : null;
  const uebrige = teile.filter((a) => !a.name && (a.titel || a.text));
  const rahmen = thema.frame ?? [];

  const eigeneTafeln = tafelnVon(thema, tafeln);
  const [aufmacher, ...weitere] = bilder ? bildstellen(eigeneTafeln, bilder) : [];
  const gezaehlt = tafeln.some((t) => t.shows.some((z) => z.thema === thema.id));

  const fuerDieRolle = (l: Karte[]) => (mitRolle ? l.filter((k) => fuerRolle(k.roles, rolle)) : l);
  const genannt = thema.cards.map((c) => karten.find((k) => k.id === c)).filter((k): k is Karte => !!k);
  const zeigend = karten.filter((k) => k.topics.includes(thema.id) && !thema.cards.includes(k.id));

  return (
    <article className="themenseite">
      <p className="herkunft">
        {rueckweg ? <ZurLesestelle weg={rueckweg} /> : <Link to={`/intern/bibliothek/${thema.presentation_id}#kapitel-${thema.chapter}`}><ChevronLeft aria-hidden strokeWidth={1.7} /> {thema.chapter}. {kapitel?.titel}</Link>}
      </p>
      <Seitengruppe ueberblick={ueberblick} unterseiten={unterseiten} offen={thema.id} />
      <header className={aufmacher ? "mit-bild" : ""}>
        <div>
          <h1>{thema.title}</h1>
          <Text inhalt={kurz} lesetext className="kurzantwort" />
          {mitRolle && thema.roles.length > 0 && (
            <p className="leise">
              Gilt für {thema.roles.map(rollenName).join(", ")}.
              {rolle && !fuerRolle(thema.roles, rolle) && ` Du hast „${rollenName(rolle)}“ gewählt.`}
            </p>
          )}
        </div>
        {aufmacher && <Abbildung stelle={aufmacher} />}
      </header>

      <div className={`seitentext ${weitere.length ? "mit-rand" : ""}`}>
        <div className="spalte">
          {hintergrund && <Abschnittsteil titel="Historischer Hintergrund" className="hintergrund"><Text inhalt={hintergrund} lesetext /></Abschnittsteil>}
          {!!thema.tree?.length && <Abschnittsteil titel="Gliederung" id="gliederung"><Gliederungsbaum baum={thema.tree} /></Abschnittsteil>}
          {(rahmen.length > 0 || darstellung) && (
            <Abschnittsteil titel="Unsere Darstellung" id="darstellung" className="unsere">
              {darstellung && <Text inhalt={darstellung} lesetext />}
              {rahmen.length > 0 && <RahmenTabelle rahmen={rahmen} rolle={mitRolle ? rolle : null} stufeVon={stufeVon} />}
              {mitRolle && <p><Link to={`/intern/bibliothek/${thema.presentation_id}/pruefliste`}>In der Prüfliste ansehen</Link></p>}
            </Abschnittsteil>
          )}
          {quellen && <Abschnittsteil titel="Was die Quellen sagen" id="quellen"><Text inhalt={quellen} lesetext /></Abschnittsteil>}
          {(befund || gezaehlt) && (
            <Abschnittsteil titel="Was Bilder und Funde zeigen" id="befund">
              {gezaehlt && <Zaehltabelle thema={thema.id} tafeln={tafeln} darstellung={band} />}
              <Text inhalt={befund} lesetext />
            </Abschnittsteil>
          )}
          {uebrige.map((a, i) => <Abschnittsteil key={i} titel={a.titel}><Text inhalt={a.text} lesetext /></Abschnittsteil>)}
          {offen && (
            <Abschnittsteil titel="Was wir noch nicht wissen" id="offen">
              <ul className="offen">{offeneFragen(fuerLesende(offen)).map((f, i) => <li key={i}><Text inhalt={f} lesetext /></li>)}</ul>
            </Abschnittsteil>
          )}
          {ueberblick === thema && <Unterseiten themen={unterseiten} />}
        </div>
        {weitere.length > 0 && <aside aria-label="Bilder zum Text">{weitere.slice(0, BILDER_AM_RAND).map((b) => <Abbildung key={b.tafel.id} stelle={b} />)}</aside>}
      </div>

      <Nachweise
        key={thema.id}
        genannt={fuerDieRolle(genannt)}
        zeigend={fuerDieRolle(zeigend)}
        fehlend={thema.cards.filter((c) => !karten.some((k) => k.id === c))}
        tafeln={eigeneTafeln}
        offen={hash === "#belege"}
      />
      {arbeitsliste && (
        <details className="nachweise">
          <summary>Arbeitsliste, nur für Pflegende sichtbar <small>{offeneFragen(arbeitsliste).length}</small><ChevronDown aria-hidden strokeWidth={1.7} /></summary>
          <Text inhalt={arbeitsliste} />
        </details>
      )}
      <Blaettern thema={thema} folge={(kapitel?.themen ?? []).filter((t) => !mitRolle || fuerRolle(t.roles, rolle))} />
      {(pflegen || thema.as_of) && (
        <p className="stand">{[pflegen && thema.id, thema.as_of && `Stand ${datumDe(thema.as_of)}`].filter(Boolean).join(", ")}</p>
      )}
    </article>
  );
}

function Abschnittsteil({ titel, id, className, children }: { titel: string | null; id?: string; className?: string; children: ReactNode }) {
  return <section id={id} className={className}>{titel && <h2>{titel}</h2>}{children}</section>;
}

/** Karten und Bildtafeln, auf die sich die Seite stützt, zugeklappt mit ihrer Anzahl. */
function Nachweise({ genannt, zeigend, fehlend, tafeln, offen }: {
  genannt: Karte[];
  /** Karten, die auf die Seite zeigen, ohne dass sie dort genannt sind. */
  zeigend: Karte[];
  /** Kennungen, zu denen es noch keine Karte gibt. */
  fehlend: string[];
  tafeln: Tafel[];
  offen: boolean;
}) {
  const [stufe, setStufe] = useState<Stufe | null>(null);
  const [nummern, nummernZeigen] = useKartennummern();
  const alle = [...genannt, ...zeigend];
  if (!alle.length && !tafeln.length) return null;
  const inStufe = (l: Karte[]) => (stufe ? l.filter((k) => k.grade === stufe) : l);
  const stufen = (["Q", "F", "A"] as Stufe[]).filter((s) => alle.some((k) => k.grade === s));
  return (
    <details id="belege" className="nachweise" open={offen || undefined}>
      <summary>
        Belege <small>{[alle.length && `${alle.length} ${alle.length === 1 ? "Karte" : "Karten"}`, tafeln.length && `${tafeln.length} ${tafeln.length === 1 ? "Bildtafel" : "Bildtafeln"}`].filter(Boolean).join(", ")}</small>
        <ChevronDown aria-hidden strokeWidth={1.7} />
      </summary>
      {stufen.length > 1 && (
        <div role="group" aria-label="Nach Belegstufe filtern" className="arten">
          {[null, ...stufen].map((s) => (
            <button key={s ?? "alle"} type="button" aria-pressed={stufe === s} onClick={() => setStufe(s)}>
              {s ? STUFE[s].label : "Alle"} <span>{s ? alle.filter((k) => k.grade === s).length : alle.length}</span>
            </button>
          ))}
        </div>
      )}
      {inStufe(genannt).length > 0 && <ul className="kartenliste">{inStufe(genannt).map((k) => <KartenZeile key={k.id} karte={k} />)}</ul>}
      {inStufe(zeigend).length > 0 && (
        <>
          <h3>Weitere Karten zu diesem Thema</h3>
          <ul className="kartenliste">{inStufe(zeigend).map((k) => <KartenZeile key={k.id} karte={k} />)}</ul>
        </>
      )}
      {fehlend.length > 0 && <p className="leise">Noch nicht in der Bibliothek: {fehlend.join(", ")}</p>}
      {tafeln.length > 0 && (
        <>
          <h3>Bildtafeln</h3>
          <ul className="tafelzeilen">
            {tafeln.map((t) => (
              <li key={t.id}><Link to={`/intern/bibliothek/tafel/${t.id}`}><span>{t.title}</span><small>{[datierungText(t), t.id].filter(Boolean).join(", ")}</small></Link></li>
            ))}
          </ul>
        </>
      )}
      <label className="nummern">
        <Checkbox checked={nummern} onCheckedChange={(an) => nummernZeigen(an === true)} /> Kartennummern im Text zeigen
      </label>
    </details>
  );
}

/** Weiter zur nächsten Seite des Kapitels; am Ende zurück zum Inhalt. */
function Blaettern({ thema, folge }: { thema: Thema; folge: Thema[] }) {
  const stelle = folge.findIndex((t) => t.id === thema.id);
  const vorige = folge[stelle - 1];
  const naechste = stelle >= 0 ? folge[stelle + 1] : undefined;
  const { data: tafeln } = useTafeln();
  const { data: bilder } = useBilder();
  useAdressenVoraus(useMemo(
    () => (naechste && tafeln && bilder ? bildstellen(tafelnVon(naechste, tafeln), bilder).slice(0, 1 + BILDER_AM_RAND).map((b) => b.pfad) : []),
    [naechste, tafeln, bilder],
  ));
  return (
    <nav aria-label="Im Kapitel weiterlesen" className="blaettern">
      {vorige && (
        <Link to={`/intern/bibliothek/thema/${vorige.id}`}>
          <ChevronLeft aria-hidden strokeWidth={1.7} /><span><small>Vorige Seite</small><b>{vorige.title}</b></span>
        </Link>
      )}
      <Link to={naechste ? `/intern/bibliothek/thema/${naechste.id}` : `/intern/bibliothek/${thema.presentation_id}#kapitel-${thema.chapter + 1}`} className="vor">
        <span><small>{naechste ? "Nächste Seite" : "Ende des Kapitels"}</small><b>{naechste?.title ?? "Weiter im Inhalt"}</b></span><ChevronRight aria-hidden strokeWidth={1.7} />
      </Link>
    </nav>
  );
}
