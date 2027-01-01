import { useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ArrowRight, ChevronDown } from "lucide-react";
import { ANSICHTEN, Belege, Bildtafeln, Offen, Quellen, useAnzahl } from "@/components/bibliothek/Ansichten";
import { KartenZeile, Rahmen, Text } from "@/components/bibliothek/Bausteine";
import { KapitelEinleitung, RollenWahl } from "@/components/bibliothek/Themen";
import { Ladekreis } from "@/components/ui/ladekreis";
import { Switch } from "@/components/ui/switch";
import {
  useAdressenVoraus, useBibliotheksrechte, useBilder, useBildAdresse, useDarstellungen, useEntwuerfeZeigen, useGewaehlteRolle, useKapitel, useKarten, useTafeln,
} from "@/hooks/useBibliothek";
import { hausfarbe } from "@/neu/components/bibliothek/Regal";
import {
  KAPITEL_AUSRUESTUNG, darstellungsText, fuerRolle, nachGruppe, sichtbareEinleitung, themenBaum,
  type Darstellung, type EinleitungsAbsatz, type Thema, type ThemaImBaum,
} from "@/lib/bibliothek";
import { kapitelbloecke, kapitelstellen, sichtbareKapitel, type Kapiteltext as Kapitel, type Titelbild } from "@/lib/bibliothekKapitel";
import { Abbildung } from "@/neu/components/bibliothek/Abbildung";
import { Kapiteltext } from "@/neu/components/bibliothek/Kapiteltext";
import { Nachschlagefenster } from "@/neu/components/bibliothek/Nachschlagen";
import { useBreit } from "@/neu/hooks/useBereiche";
import { aufmacher, bildstellen, useBuch, useSprungziel, type Bildstelle, type Buchkapitel } from "@/neu/hooks/useBuch";

const REGAL = { label: "Wissensbibliothek", to: "/intern/bibliothek" };

/** Unter dieser Nummer steht der Einstieg in den Band, vor dem ersten Kapitel. */
const EINSTIEG = 0;

/**
 * Ein Band als Buch: Titelseite, Einstieg, Inhaltsverzeichnis, dann Kapitel für
 * Kapitel. Wo ein Kapitel ausgearbeitet ist, steht sein Text; sonst stehen dort
 * die kurze Einleitung und ein Bild. Belege, Bildtafeln, Quellen und Offenes
 * sind eigene Ansichten und stehen mit ihrer Anzahl am Ende.
 *
 * Die Ansicht steht in der Adresse (`?reiter=`): „Zurück“ führt aus den
 * Belegen wieder ins Buch.
 */
export default function BibliothekDarstellung() {
  const { darstellung: id } = useParams();
  const [params] = useSearchParams();
  const ansicht = ANSICHTEN.find((a) => a.id === params.get("reiter"));
  const { band, kapitel, bilder, laedt } = useBuch(id);
  const { isLoading: texteLaden, failureCount } = useKapitel();
  const [rolle, waehlen] = useGewaehlteRolle(id);
  const wartet = laedt || (texteLaden && failureCount === 0);

  useSprungziel(!!band && !wartet);

  if (wartet) return <Ladekreis />;
  if (!band) {
    return (
      <Rahmen krumen={[REGAL]} titel="Darstellung nicht gefunden">
        <p className="leise">Eine Darstellung „{id}“ gibt es nicht.</p>
      </Rahmen>
    );
  }

  if (ansicht) {
    return (
      <Rahmen krumen={[REGAL, { label: band.title, to: `/intern/bibliothek/${band.id}` }, { label: ansicht.label }]} titel={ansicht.label}>
        {ansicht.id === "belege" && <Belege d={band} rolle={rolle} />}
        {ansicht.id === "tafeln" && <Tafelwand band={band} />}
        {ansicht.id === "quellen" && <Quellen d={band} />}
        {ansicht.id === "offen" && <Offen d={band} />}
      </Rahmen>
    );
  }

  return <Buch band={band} kapitel={kapitel} bilder={bilder} rolle={rolle} waehlen={waehlen} />;
}

interface Rollenstand {
  rolle: string | null;
  waehlen: (rolle: string | null) => void;
}

function Buch({ band, kapitel, bilder, ...rollen }: Rollenstand & { band: Darstellung; kapitel: Buchkapitel[]; bilder: Map<number, Bildstelle> }) {
  const { pflegen } = useBibliotheksrechte();
  const { data: alleTexte = [] } = useKapitel();
  const { data: baende = [] } = useDarstellungen();
  const [entwuerfe, entwuerfeSetzen] = useEntwuerfeZeigen();
  const { beschreibung, einleitungen } = useMemo(() => darstellungsText(band.body), [band.body]);
  const texte = useMemo(() => sichtbareKapitel(alleTexte, band.id, entwuerfe), [alleTexte, band.id, entwuerfe]);
  const einstieg = texte.get(EINSTIEG);
  const titelbild = einstieg?.data.titelbild;
  const absaetze = (beschreibung ?? "").trim().split(/\n\s*\n/).filter(Boolean);
  const [vorspann = "", ...mehr] = titelbild?.satz ? [titelbild.satz, ...absaetze] : absaetze;
  const { data: tafeln } = useTafeln();
  const { data: verzeichnis } = useBilder();
  useAdressenVoraus(useMemo(
    () => (tafeln && verzeichnis ? aufmacher(kapitel.flatMap((k) => k.themen), tafeln, verzeichnis) : []),
    [kapitel, tafeln, verzeichnis],
  ));
  const mitEntwuerfen = pflegen && (einleitungen.size > 0 || alleTexte.some((k) => k.presentation_id === band.id && k.status === "draft"));
  return (
    <article className="aufgeschlagen" style={{ "--hervor": hausfarbe(baende.map((b) => b.id), band.id) } as React.CSSProperties}>
      <Titelseite band={band} titelbild={titelbild} vorspann={vorspann} mitListe={[...texte.values()].some((t) => t.data.liste?.length)} anfang={einstieg || mehr.length ? "einstieg" : `kapitel-${kapitel[0]?.nr}`} />
      {mitEntwuerfen && (
        <label className="entwuerfe">
          <Switch checked={entwuerfe} onCheckedChange={entwuerfeSetzen} />
          Entwürfe zeigen. Texte, die noch niemand freigegeben hat, sehen nur Pflegende.
        </label>
      )}
      {(einstieg || mehr.length > 0) && (
        <section id="einstieg" className="einstieg">
          {einstieg && <><Entwurfsmarke text={einstieg} /><Kapiteltext kapitel={einstieg} /></>}
          {mehr.length > 0 && <div className="absatz beschreibung"><Text inhalt={mehr.join("\n\n")} lesetext /></div>}
        </section>
      )}
      <Verzeichnis kapitel={kapitel} texte={texte} />
      {kapitel.map((k) => (
        <Kapitelseite
          key={k.nr}
          band={band}
          kapitel={k}
          text={texte.get(k.nr)}
          bild={bilder.get(k.nr)}
          einleitung={sichtbareEinleitung(einleitungen.get(k.nr), k.status, { entwuerfe, pflegen })}
          {...rollen}
        />
      ))}
      <Weiterfuehrend id={band.id} themen={kapitel.flatMap((k) => k.themen)} />
    </article>
  );
}

/** Ein Titel, der nicht mitten in „Pionier-Bataillon“ umbricht. Sehr lange Wörter dürfen es, sonst ragten sie am Handy hinaus. */
const Titel = ({ text }: { text: string }) => (
  <>{text.replace(/\b(Nr\.) /g, "$1\u00a0").split(/(\S+-\S+)/).map((teil, i) => (i % 2 && teil.length <= 18 ? <span key={i} className="ganz">{teil}</span> : teil))}</>
);

/** Ein Bild, das sofort in der Vorschau da ist; die große Fassung legt sich darüber, wo der Platz sie braucht. */
function Ladebild({ pfad, alt }: { pfad: string; alt: string }) {
  const breit = useBreit();
  const adresse = useBildAdresse(pfad, breit ? "ganz" : "vorschau");
  const bild = adresse?.preview ?? adresse?.full;
  return (
    <>
      {bild && <img src={bild} alt={alt} decoding="async" />}
      {breit && adresse?.full && adresse.full !== bild && <img src={adresse.full} alt="" decoding="async" />}
    </>
  );
}

/**
 * Titel, ein Satz dazu, zwei Wege hinein und das Bild des Bandes. Mit eigenem
 * Titelbild wächst es beim Scrollen über die ganze Seite.
 */
function Titelseite({ band, titelbild, vorspann, mitListe, anfang }: { band: Darstellung; titelbild: Titelbild | undefined; vorspann: string; mitListe: boolean; anfang: string }) {
  const titel = (
    <div className="titel">
      <h1><Titel text={band.title} /></h1>
      {!titelbild?.satz && <p className="zeit">{[band.epoch, band.period].filter(Boolean).join(", ")}</p>}
      <Text inhalt={vorspann} lesetext />
      <div className="tueren">
        <Link to={{ hash: anfang }}><b>Ich fange neu an</b><small>{mitListe ? "Lesen, Bilder ansehen, Liste mitnehmen" : "Lesen, Bilder ansehen, Kapitel für Kapitel"}</small><ArrowRight aria-hidden strokeWidth={1.7} /></Link>
        <Nachschlagefenster band={band.id}>
          <button type="button"><b>Ich suche eine Quelle</b><small>Frage eingeben, Antwort mit Fundstelle</small><ArrowRight aria-hidden strokeWidth={1.7} /></button>
        </Nachschlagefenster>
      </div>
    </div>
  );
  if (titelbild?.bild) {
    const [links = "50", oben = "50"] = (titelbild.ausschnitt ?? "").split(/\s+/).filter(Boolean);
    return (
      <header className="auftakt">
        <div className="halt">
          {titel}
          <figure className="wachsend" style={{ "--ausschnitt": `${links}% ${oben}%` } as React.CSSProperties}>
            <Ladebild pfad={titelbild.bild} alt={titelbild.alt ?? titelbild.text ?? ""} />
            {titelbild.text && <figcaption>{titelbild.text}</figcaption>}
          </figure>
        </div>
      </header>
    );
  }
  return (
    <header className={`titelseite ${band.image ? "mit-bild" : ""}`}>
      {titel}
      {band.image && <div className="titelbild"><Ladebild pfad={band.image} alt="" /></div>}
    </header>
  );
}

const Entwurfsmarke = ({ text }: { text: Kapitel }) =>
  text.status === "draft" ? <p className="entwurfsmarke">Entwurf, nur für Pflegende sichtbar</p> : null;

/** Die Überschriften eines ausgearbeiteten Kapitels als Sprungziele. */
function Stellen({ text }: { text: Kapitel | undefined }) {
  const stellen = useMemo(() => kapitelstellen(kapitelbloecke(text?.body), text?.data), [text]);
  if (!text || !stellen.length) return null;
  return (
    <ul className="stellen">
      {stellen.map((s) => <li key={s.anker}><Link to={{ hash: `kapitel-${text.chapter}-${s.anker}` }}>{s.titel}</Link></li>)}
    </ul>
  );
}

function Verzeichnis({ kapitel, texte }: { kapitel: Buchkapitel[]; texte: Map<number, Kapitel> }) {
  return (
    <nav className="verzeichnis" aria-labelledby="verzeichnis">
      <h2 id="verzeichnis">Inhalt</h2>
      <ol>
        {kapitel.map((k) => (
          <li key={k.nr}>
            <Link to={{ hash: `kapitel-${k.nr}` }}><i>{k.nr}</i><b>{k.titel}</b>{k.text && <small>{k.text}</small>}</Link>
            <Stellen text={texte.get(k.nr)} />
          </li>
        ))}
      </ol>
    </nav>
  );
}

function Kapitelseite({ band, kapitel: k, text, bild, einleitung, rolle, waehlen }: Rollenstand & {
  band: Darstellung;
  kapitel: Buchkapitel;
  text: Kapitel | undefined;
  bild: Bildstelle | undefined;
  /** Der kurze Text, solange das Kapitel nicht ausgearbeitet ist. */
  einleitung: EinleitungsAbsatz[];
}) {
  const mitRolle = k.nr === KAPITEL_AUSRUESTUNG;
  return (
    <section id={`kapitel-${k.nr}`} className="kapitel">
      <header className="anfang">
        <b aria-hidden className={k.nr > 9 ? "zweistellig" : undefined}>{k.nr}</b>
        <div>
          <h2><span className="sr-only">Kapitel {k.nr}: </span>{k.titel}</h2>
          {k.text && <p>{k.text}</p>}
          {text && <Entwurfsmarke text={text} />}
          <Stellen text={text} />
        </div>
      </header>
      {text ? <Kapiteltext kapitel={text} /> : (einleitung.length > 0 || bild) && (
        <div className={`kurzfassung ${bild ? "mit-bild" : ""}`}>
          <div>{einleitung.length > 0 && <KapitelEinleitung absaetze={einleitung} />}</div>
          {bild && <Abbildung stelle={bild} />}
        </div>
      )}
      <footer className="nachlesen">
        {mitRolle && k.themen.length > 0 && <RollenWahl darstellung={band} rolle={rolle} waehlen={waehlen} />}
        <Themenseiten kapitel={k} rolle={mitRolle ? rolle : null} />
        <Kapitelkarten band={band.id} themen={k.themen} />
      </footer>
    </section>
  );
}

function Themenseiten({ kapitel, rolle }: { kapitel: Buchkapitel; rolle: string | null }) {
  const baum = themenBaum(kapitel.themen, kapitel.nr);
  const sichtbar = baum.filter((b) => fuerRolle(b.thema.roles, rolle));
  if (!baum.length) return null;
  return (
    <div className="themen">
      <h3>Themenseiten</h3>
      {nachGruppe(sichtbar).map((g) => (
        <div key={g.gruppe ?? ""}>
          {g.gruppe && <h4>{g.gruppe}</h4>}
          <Themenliste knoten={g.knoten} rolle={rolle} />
        </div>
      ))}
      {!sichtbar.length && <p className="leise">Für diese Rolle keine Seite.</p>}
    </div>
  );
}

/** Alle Belege der Themenseiten eines Kapitels, zugeklappt. */
function Kapitelkarten({ band, themen }: { band: string; themen: Thema[] }) {
  const { data: karten = [] } = useKarten(band);
  const [offen, setOffen] = useState(false);
  const eigene = useMemo(() => {
    const seiten = new Set(themen.map((t) => t.id));
    const genannt = new Set(themen.flatMap((t) => t.cards));
    return karten.filter((k) => genannt.has(k.id) || k.topics.some((t) => seiten.has(t)));
  }, [karten, themen]);
  if (!eigene.length) return null;
  return (
    <details className="nachweise" onToggle={(e) => setOffen(e.currentTarget.open)}>
      <summary>{eigene.length === 1 ? "Die Karte zu diesem Kapitel" : `Alle ${eigene.length} Karten zu diesem Kapitel`}<ChevronDown aria-hidden strokeWidth={1.7} /></summary>
      {offen && <ul className="kartenliste">{eigene.map((k) => <KartenZeile key={k.id} karte={k} />)}</ul>}
    </details>
  );
}

function Themenliste({ knoten, rolle }: { knoten: ThemaImBaum<Thema>[]; rolle: string | null }) {
  const sichtbar = knoten.filter((k) => fuerRolle(k.thema.roles, rolle));
  if (!sichtbar.length) return null;
  return (
    <ul>
      {sichtbar.map((k) => (
        <li key={k.thema.id}>
          <Link to={`/intern/bibliothek/thema/${k.thema.id}`}>{k.thema.title}</Link>
          <Themenliste knoten={k.kinder} rolle={rolle} />
        </li>
      ))}
    </ul>
  );
}

/** Am Ende des Buches: die übrigen Ansichten mit ihrer Anzahl. */
function Weiterfuehrend({ id, themen }: { id: string; themen: Thema[] }) {
  const anzahl = useAnzahl(id, themen);
  return (
    <nav aria-label="Weitere Ansichten" className="anhang">
      <h2>Anhang</h2>
      <ul>
        {ANSICHTEN.map((a) => (
          <li key={a.id}>
            <Link to={{ search: `?reiter=${a.id}` }}>
              <span><b>{a.label}</b><small>{a.hinweis}</small></span>
              <i>{anzahl[a.id]}</i>
              <ArrowRight aria-hidden strokeWidth={1.7} />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Alle Bildtafeln eines Bandes als Wand aus Bildern; was kein Bild hat, steht darunter als Liste. */
function Tafelwand({ band }: { band: Darstellung }) {
  const { data: tafeln = [] } = useTafeln();
  const { data: bilder } = useBilder();
  const eigene = tafeln.filter((t) => t.presentation_id === band.id);
  const mitBild = bilder ? bildstellen(eigene, bilder) : [];
  if (bilder && !mitBild.length) return <Bildtafeln d={band} />;
  const ohne = eigene.filter((t) => !mitBild.some((b) => b.tafel === t));
  return (
    <>
      <div className="tafelwand">{mitBild.map((b) => <Abbildung key={b.tafel.id} stelle={b} />)}</div>
      {bilder && ohne.length > 0 && (
        <ul className="tafelzeilen">
          {ohne.map((t) => <li key={t.id}><Link to={`/intern/bibliothek/tafel/${t.id}`}><span>{t.title}</span><small>{t.id}</small></Link></li>)}
        </ul>
      )}
    </>
  );
}
