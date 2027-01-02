import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { ANSICHTEN, Belege, Bildtafeln, Offen, Quellen, useAnzahl, type Ansicht } from "@/components/bibliothek/Ansichten";
import { Rahmen, Text } from "@/components/bibliothek/Bausteine";
import { Kapiteluebersicht, RollenWahl } from "@/components/bibliothek/Themen";
import {
  useBibliotheksrechte, useBildAdresse, useDarstellungen, useEntwuerfeZeigen, useGewaehlteRolle, useKarten, useThemen,
} from "@/hooks/useBibliothek";
import { useAnGemerkterStelle } from "@/hooks/useLesestelle";
import {
  KAPITEL_AUSRUESTUNG, abschnitt, darstellungsText, fuerLesende, kapitelDer, kartenZahl, offeneFragen,
  sichtbareEinleitung, type Darstellung, type Thema,
} from "@/lib/bibliothek";
import { OffeneFragen } from "@/components/bibliothek/OffeneFragen";
import { TeilenKnopf } from "@/components/bibliothek/Teilen";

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
  const anStelle = useAnGemerkterStelle();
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
    if (!hash || !d || anStelle) return;
    const t = setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView(), 50);
    return () => clearTimeout(t);
  }, [hash, d, ansicht, anStelle]);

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
      aktion={pflegen && <TeilenKnopf darstellung={d.id} />}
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
  const adresse = useBildAdresse(d.image || null, "vorschau");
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
  const anzahl = useAnzahl(d.id, themen);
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
      <OffeneFragen fragen={fragen} />
    </div>
  );
}
