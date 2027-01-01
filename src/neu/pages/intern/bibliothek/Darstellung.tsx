import { useEffect, useMemo } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { ANSICHTEN, Belege, Bildtafeln, Offen, Quellen, useAnzahl } from "@/components/bibliothek/Ansichten";
import { Rahmen, Text } from "@/components/bibliothek/Bausteine";
import { KapitelEinleitung, RollenWahl } from "@/components/bibliothek/Themen";
import { Ladekreis } from "@/components/ui/ladekreis";
import { Switch } from "@/components/ui/switch";
import { useAdressenVoraus, useBibliotheksrechte, useBilder, useBildAdresse, useEntwuerfeZeigen, useGewaehlteRolle, useTafeln } from "@/hooks/useBibliothek";
import {
  KAPITEL_AUSRUESTUNG, KAPITEL_STATUS, darstellungsText, fuerRolle, nachGruppe, sichtbareEinleitung, themenBaum,
  type Darstellung, type EinleitungsAbsatz, type Thema, type ThemaImBaum,
} from "@/lib/bibliothek";
import { Abbildung } from "@/neu/components/bibliothek/Abbildung";
import { aufmacher, bildstellen, useBuch, type Bildstelle, type Buchkapitel } from "@/neu/hooks/useBuch";

const REGAL = { label: "Wissensbibliothek", to: "/intern/bibliothek" };

/**
 * Ein Band als Buch: Titelseite, dann Kapitel für Kapitel mit seiner großen
 * Ziffer, einem Bild und den Themenseiten. Belege, Bildtafeln, Quellen und
 * Offenes sind eigene Ansichten und stehen mit ihrer Anzahl am Ende.
 *
 * Die Ansicht steht in der Adresse (`?reiter=`): „Zurück“ führt aus den
 * Belegen wieder ins Buch.
 */
export default function BibliothekDarstellung() {
  const { darstellung: id } = useParams();
  const { hash } = useLocation();
  const [params] = useSearchParams();
  const ansicht = ANSICHTEN.find((a) => a.id === params.get("reiter"));
  const { band, kapitel, bilder, laedt } = useBuch(id);
  const [rolle, waehlen] = useGewaehlteRolle(id);

  // Ein Sprung zu „#kapitel-8“ oder „#bereich-3“ kommt vor den Daten an.
  useEffect(() => {
    if (!hash || !band) return;
    const t = setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView(), 50);
    return () => clearTimeout(t);
  }, [hash, band, ansicht]);

  if (laedt) return <Ladekreis />;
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

  return (
    <article>
      <Titelseite band={band} />
      <RollenWahl
        darstellung={band}
        rolle={rolle}
        waehlen={waehlen}
        zusatz={kapitel.some((k) => k.nr === KAPITEL_AUSRUESTUNG && k.themen.length > 0) && <a href={`#kapitel-${KAPITEL_AUSRUESTUNG}`}>Zum Kapitel</a>}
      />
      <Kapitelfolge band={band} kapitel={kapitel} bilder={bilder} rolle={rolle} />
      <Weiterfuehrend id={band.id} themen={kapitel.flatMap((k) => k.themen)} />
    </article>
  );
}

function Titelseite({ band }: { band: Darstellung }) {
  const adresse = useBildAdresse(band.image || null);
  const { beschreibung } = useMemo(() => darstellungsText(band.body), [band.body]);
  return (
    <header className={`titelseite ${band.image ? "mit-bild" : ""}`}>
      <div>
        <h1>{band.title}</h1>
        <p className="zeit">{[band.epoch, band.period].filter(Boolean).join(", ")}</p>
        <Text inhalt={beschreibung} lesetext />
      </div>
      {band.image && (
        // Bis das ganze Bild geladen ist, steht die Vorschau an seiner Stelle.
        <div className="titelbild" style={adresse?.preview ? { backgroundImage: `url("${adresse.preview}")` } : undefined}>
          {adresse && <img src={adresse.full} alt="" decoding="async" />}
        </div>
      )}
    </header>
  );
}

function Kapitelfolge({ band, kapitel, bilder, rolle }: {
  band: Darstellung;
  kapitel: Buchkapitel[];
  bilder: Map<number, Bildstelle>;
  rolle: string | null;
}) {
  const { pflegen } = useBibliotheksrechte();
  const [entwuerfe, entwuerfeSetzen] = useEntwuerfeZeigen();
  const { einleitungen } = useMemo(() => darstellungsText(band.body), [band.body]);
  const { data: tafeln } = useTafeln();
  const { data: verzeichnis } = useBilder();
  useAdressenVoraus(useMemo(
    () => (tafeln && verzeichnis ? aufmacher(kapitel.flatMap((k) => k.themen), tafeln, verzeichnis) : []),
    [kapitel, tafeln, verzeichnis],
  ));
  return (
    <>
      {pflegen && einleitungen.size > 0 && (
        <label className="entwuerfe">
          <Switch checked={entwuerfe} onCheckedChange={entwuerfeSetzen} />
          Entwürfe zeigen: Einleitungen von Kapiteln, die noch nicht bereit sind
        </label>
      )}
      <ol className="kapitelfolge">
        {kapitel.map((k) => (
          <Kapitel
            key={k.nr}
            kapitel={k}
            bild={bilder.get(k.nr)}
            rolle={k.nr === KAPITEL_AUSRUESTUNG ? rolle : null}
            einleitung={sichtbareEinleitung(einleitungen.get(k.nr), k.status, { entwuerfe, pflegen })}
            mitStand={pflegen}
          />
        ))}
      </ol>
    </>
  );
}

/**
 * Ein Kapitel: links die Ziffer, daneben Titel, Text und Themenseiten, rechts
 * ein Bild. Ohne Bild rücken die Themenseiten an dessen Stelle.
 */
function Kapitel({ kapitel: k, bild, rolle, einleitung, mitStand }: {
  kapitel: Buchkapitel;
  bild: Bildstelle | undefined;
  /** Die gewählte Rolle, wenn sie in diesem Kapitel zählt. */
  rolle: string | null;
  einleitung: EinleitungsAbsatz[];
  /** Den Arbeitsstand zeigen, nur für Pflegende. */
  mitStand: boolean;
}) {
  const baum = themenBaum(k.themen, k.nr);
  const sichtbar = baum.filter((b) => fuerRolle(b.thema.roles, rolle));
  const stand = mitStand && k.status ? KAPITEL_STATUS[k.status] : null;
  return (
    <li id={`kapitel-${k.nr}`} className={`kapitel ${bild ? "mit-bild" : ""}`}>
      <span className="ziffer" aria-hidden>{k.nr}</span>
      <div className="kapiteltext">
        <h2><span className="sr-only">Kapitel {k.nr}: </span>{k.titel}</h2>
        {k.text && <p className="satz">{k.text}</p>}
        {stand && <p className="stand">{stand}</p>}
        {einleitung.length > 0 && <KapitelEinleitung absaetze={einleitung} />}
      </div>
      {bild && <Abbildung stelle={bild} />}
      <div className="themen">
        {nachGruppe(sichtbar).map((g) => (
          <div key={g.gruppe ?? ""}>
            {g.gruppe && <h3>{g.gruppe}</h3>}
            <Themenliste knoten={g.knoten} rolle={rolle} />
          </div>
        ))}
        {baum.length > 0 && !sichtbar.length && <p className="leise">Für diese Rolle keine Seite.</p>}
      </div>
    </li>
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
        <ul className="zeilen">
          {ohne.map((t) => <li key={t.id}><Link to={`/intern/bibliothek/tafel/${t.id}`}><span>{t.title}</span><small>{t.id}</small></Link></li>)}
        </ul>
      )}
    </>
  );
}
