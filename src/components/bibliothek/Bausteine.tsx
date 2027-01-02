import { kleid } from "@/lib/neueAnsicht";
import { Suspense, lazy, useState } from "react";
import { Link } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ChevronRight, Image as BildZeichen, ImageOff, Maximize2 } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SEITE } from "@/lib/layout";
import { Seitenkopf, type Krume, type SeitenkopfProps } from "@/components/intern/Seitenkopf";
import {
  EINORDNUNG_LINK, RECHTE, STATUS, STUFE, belegeAlsFussnoten, datierungText, fuerLesende, kartenVerlinken,
  type KartenStatus, type Rechte, type Stufe,
} from "@/lib/bibliothek";
import { useRueckweg } from "@/hooks/useLesestelle";
import { rechnerAbtrennen } from "@/lib/laengenmasse";
import { spaltenBenennen } from "@/lib/tabellenspalten";
import {
  useBibliotheksrechte, useBildAdresse, useBilder, useKarten, useKartennummern, useTafeln, useThemen, useVerweise,
} from "@/hooks/useBibliothek";

const Laengenrechner = lazy(() => import("@/components/bibliothek/Laengenrechner"));

export type { Krume };

/**
 * Der Rahmen jeder Bibliotheksseite: der gemeinsame Seitenkopf, und eine klare
 * Auskunft, wenn das Leserecht fehlt – statt einer leeren Liste, die aussieht,
 * als gäbe es nichts.
 */
export function Rahmen({
  krumen, titel, untertitel, aktion, weitere, children,
}: Pick<SeitenkopfProps, "krumen" | "titel" | "untertitel" | "aktion" | "weitere"> & {
  children: React.ReactNode;
}) {
  const { lesen, gast } = useBibliotheksrechte();
  const rueckweg = useRueckweg();

  return (
    <div className={SEITE}>
      <Seitenkopf
        krumen={krumen}
        titel={titel}
        untertitel={untertitel}
        aktion={aktion}
        weitere={weitere}
        fehlendesRecht={lesen ? undefined : "library.read"}
        gast={gast}
        rueckweg={rueckweg}
      />
      {lesen && children}
    </div>
  );
}

/**
 * Text aus der Bibliothek. Kennungen werden zu Links, Links innerhalb der
 * Seite bleiben im selben Fenster.
 *
 * Als Lesetext (`lesetext`) fallen Arbeitsvermerke weg – Pflegende sehen
 * „(Einordnung)“ noch, aber zurückgenommen –, Karten und Tafeln in Klammern
 * werden zu Fußnoten, es sei denn, die Person hat die Nummern eingeschaltet,
 * und Verweise auf Themenseiten zeigen deren Titel.
 *
 * Ein Block „```laengenrechner“ wird zum Längenrechner.
 */
export function Text({ inhalt, ...darstellung }: TextProps) {
  if (!inhalt) return null;
  return (
    <>
      {rechnerAbtrennen(inhalt).map((teil, i) =>
        teil.art === "rechner" ? (
          <Suspense key={i} fallback={null}><Laengenrechner block={teil.inhalt} /></Suspense>
        ) : (
          <Fliesstext key={i} inhalt={teil.inhalt} {...darstellung} />
        )
      )}
    </>
  );
}

interface TextProps {
  inhalt: string | null | undefined;
  className?: string;
  lesetext?: boolean;
  /** Zahl je Karte und Tafel: Fußnoten zeigen sie statt Belegstufe oder Bildzeichen. */
  nummern?: ReadonlyMap<string, number>;
}

function Fliesstext({ inhalt, className = "", lesetext = false, nummern }: TextProps & { inhalt: string }) {
  const [nummernZeigen] = useKartennummern();
  const { pflegen } = useBibliotheksrechte();
  const lesbar = lesetext ? fuerLesende(inhalt, { einordnungZeigen: pflegen }) : inhalt;
  const aufbereitet = lesetext && !nummernZeigen ? belegeAlsFussnoten(lesbar) : lesbar;
  return (
    <div className={`prose prose-sm dark:prose-invert max-w-[68ch] prose-p:my-2 prose-a:text-primary
      prose-table:my-3 prose-th:px-2 prose-td:px-2 prose-th:py-1 prose-td:py-1 prose-table:text-[0.8125rem] ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[spaltenBenennen]}
        components={{
          a: ({ href, title, children }) =>
            href === EINORDNUNG_LINK ? (
              <span className="text-xs text-muted-foreground/80" title="Redaktionelle Einordnung, ohne Karte – nur für Pflegende sichtbar">
                {children}
              </span>
            ) : href?.startsWith("/intern/bibliothek/tafel/") && title === "fussnote" ? (
              <TafelFussnote id={href.split("/").pop()!} nummer={nummern?.get(href.split("/").pop()!)} />
            ) : href?.startsWith("/intern/bibliothek/karte/") ? (
              <KartenLink id={href.split("/").pop()!} fussnote={title === "fussnote"} nummer={nummern?.get(href.split("/").pop()!)}>{children}</KartenLink>
            ) : href?.startsWith("/intern/bibliothek/thema/") && lesetext && /^[A-Z][A-Z0-9]+-/.test(String(children)) ? (
              <ThemenVerweis id={href.split("/").pop()!}>{children}</ThemenVerweis>
            ) : href?.startsWith("/") || href?.startsWith("#") ? (
              <Link to={href} className={href.startsWith("/intern/bibliothek/") ? "whitespace-nowrap" : undefined}>{children}</Link>
            ) : (
              <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>
            ),
          // Breite Tabellen scrollen auf dem Handy für sich, statt die Seite zu verbreitern.
          table: ({ children, className }) => (
            <div className="-mx-1 overflow-x-auto px-1">
              <table className={className}>{children}</table>
            </div>
          ),
        }}
      >
        {kartenVerlinken(aufbereitet)}
      </ReactMarkdown>
    </div>
  );
}

/** Ein Verweis auf eine Themenseite im Lesetext: mit ihrem Titel statt der Kennung. */
function ThemenVerweis({ id, children }: { id: string; children: React.ReactNode }) {
  const { data: themen = [] } = useThemen();
  const { gast } = useBibliotheksrechte();
  const thema = themen.find((t) => t.id === id);
  // Der Freigabelink gilt vielleicht nur für einen anderen Band.
  if (gast && !thema) return <>{children}</>;
  return (
    <Link to={`/intern/bibliothek/thema/${id}`} title={thema ? undefined : id}>
      {thema ? `„${thema.title}“` : children}
    </Link>
  );
}

export function StufeAbzeichen({ stufe, gross = false, mitText = false }: {
  stufe: Stufe | "offen";
  gross?: boolean;
  mitText?: boolean;
}) {
  const offen = stufe === "offen";
  const label = offen ? "nicht belegt" : STUFE[stufe].label;
  // Zurückhaltend: ein umrandeter Buchstabe in gedeckter Farbe, keine Fläche.
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5" title={offen ? "Nicht belegt" : `${stufe} – ${label}`}>
      <span
        aria-label={offen ? "offen – nicht belegt" : `${stufe} – ${label}`}
        className={`inline-flex items-center justify-center rounded border border-border font-semibold ${
          offen ? "border-dashed text-muted-foreground" : STUFE[stufe].farbe
        } ${gross ? "h-8 min-w-8 px-1.5 text-base" : offen ? "h-5 px-1 text-[0.6875rem] font-medium" : "h-5 min-w-5 px-1 text-[0.6875rem]"}`}
      >
        {offen ? "offen" : STUFE[stufe].kurz}
      </span>
      {mitText && !offen && <span className="text-sm text-muted-foreground">{label}</span>}
    </span>
  );
}

/**
 * Eine Kartennummer im Text. Antippen zeigt Kernsatz, Stufe und Zeigebild,
 * ohne die Seite zu verlassen – wer liest, will meist nur kurz sehen, worauf
 * sich der Satz stützt.
 */
export function KartenLink({ id, children, fussnote = false, nummer }: {
  id: string;
  children?: React.ReactNode;
  /** Als hochgestellte Belegstufe statt als Nummer – für den Lesetext. */
  fussnote?: boolean;
  /** Steht in der Fußnote statt der Belegstufe. */
  nummer?: number;
}) {
  const [offen, setOffen] = useState(false);
  const { data: karten = [] } = useKarten();
  const { data: verweise = [] } = useVerweise();
  const { gast } = useBibliotheksrechte();
  const karte = karten.find((k) => k.id === id);
  const zeigebild = verweise.find((v) => v.card_id === id && v.pointer_image)?.pointer_image ?? null;

  if (!karte) {
    if (fussnote) return null;
    return <span className="whitespace-nowrap font-mono text-muted-foreground" title={gast ? undefined : "Diese Karte gibt es (noch) nicht"}>{children ?? id}</span>;
  }
  return (
    <Popover open={offen} onOpenChange={setOffen}>
      {/* Ein Span statt eines Knopfs: Vor einem Knopf darf umbrochen werden,
          und „(“ stünde allein am Zeilenende. */}
      <PopoverTrigger asChild>
        {fussnote ? (
          <sup
            role="button"
            tabIndex={0}
            aria-label={`Beleg ${id}: ${STUFE[karte.grade].label}`}
            title={`${id} – ${STUFE[karte.grade].label}`}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOffen(true); } }}
            className={`ml-px cursor-pointer rounded-sm px-0.5 text-[0.6875rem] font-semibold no-underline hover:bg-muted ${nummer ? "belegzahl" : STUFE[karte.grade].farbe}`}
          >
            {nummer ?? STUFE[karte.grade].kurz}
          </sup>
        ) : (
          <span
            role="button"
            tabIndex={0}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOffen(true); } }}
            className="cursor-pointer whitespace-nowrap font-mono text-primary underline decoration-dotted underline-offset-2 hover:decoration-solid"
          >
            {children ?? id}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent className="w-[min(22rem,calc(100vw-2rem))] space-y-2 p-3 text-sm" align="start">
        <div className="flex items-start gap-2">
          <StufeAbzeichen stufe={karte.grade} />
          <p className="leading-snug">{karte.statement}</p>
        </div>
        {offen && zeigebild && (
          <BildAnsicht pfad={zeigebild} vorschau alt={`Zeigebild zu ${id}`} className="max-h-60" />
        )}
        <Link to={`/intern/bibliothek/karte/${id}`} className="inline-flex items-center gap-1 text-primary hover:underline">
          Karte <span className="font-mono">{id}</span> öffnen <ChevronRight size={14} />
        </Link>
      </PopoverContent>
    </Popover>
  );
}

/**
 * Eine Tafel als Fußnote im Lesetext: ein kleines Bildzeichen statt einer
 * Belegstufe, die eine Tafel nicht hat. Antippen zeigt Titel und Datierung,
 * ein zweiter Tipp öffnet die Tafel.
 */
function TafelFussnote({ id, nummer }: { id: string; nummer?: number }) {
  const [offen, setOffen] = useState(false);
  const { data: tafeln = [] } = useTafeln();
  const tafel = tafeln.find((t) => t.id === id);
  if (!tafel) return null;
  const datierung = datierungText(tafel);
  return (
    <Popover open={offen} onOpenChange={setOffen}>
      <PopoverTrigger asChild>
        <sup
          role="button"
          tabIndex={0}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOffen(true); } }}
          aria-label={`Bildtafel ${id}: ${tafel.title}`}
          title={`${id} – ${tafel.title}`}
          className={`ml-px cursor-pointer rounded-sm px-0.5 hover:bg-muted ${nummer ? "belegzahl text-[0.6875rem] font-semibold" : "inline-flex align-super text-muted-foreground"}`}
        >
          {nummer ?? <BildZeichen size={11} aria-hidden />}
        </sup>
      </PopoverTrigger>
      <PopoverContent className="w-[min(22rem,calc(100vw-2rem))] space-y-2 p-3 text-sm" align="start">
        <p className="leading-snug">{tafel.title}</p>
        {datierung && <p className="text-xs text-muted-foreground">{datierung}</p>}
        <Link to={`/intern/bibliothek/tafel/${id}`} className="inline-flex items-center gap-1 text-primary hover:underline">
          Tafel <span className="font-mono">{id}</span> öffnen <ChevronRight size={14} />
        </Link>
      </PopoverContent>
    </Popover>
  );
}

export function StatusAbzeichen({ status }: { status: KartenStatus }) {
  if (status === "checked") return null;
  return <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${STATUS[status].farbe}`}>{STATUS[status].label}</span>;
}

/** Der Rechtsstatus eines Eintrags. Er richtet sich an den Verein; Gäste sehen ihn nicht. */
export function RechteAbzeichen({ rechte }: { rechte: Rechte }) {
  const { gast } = useBibliotheksrechte();
  if (gast) return null;
  return (
    <span title={RECHTE[rechte].erklaerung} className={`${kleid("rounded px-1.5", "rounded-full px-2.5")} py-0.5 text-xs font-medium ${RECHTE[rechte].farbe}`}>
      Rechte: {RECHTE[rechte].label}
    </span>
  );
}

/**
 * Ein Bild aus dem Ordner der Bibliothek in SharePoint. Ein Tipp öffnet es
 * gross; dort lässt es sich in Originalgrösse ansehen und verschieben – für
 * Kleingedrucktes auf einer ganzen Seite.
 *
 * `vorschau` zeigt erst die Fassung mit 800 px: Ein Seitenscan hat gern ein
 * Megabyte, und auf dem Handy am Lagerplatz zählt jedes. Die ganze Datei lädt erst, wer das Bild öffnet.
 */
export function BildAnsicht({
  pfad, alt, vorschau = false, className = "", beschriftung,
}: {
  pfad: string | null;
  alt: string;
  vorschau?: boolean;
  className?: string;
  beschriftung?: string;
}) {
  const [offen, setOffen] = useState(false);
  const [voll, setVoll] = useState(false);
  const { data: bilder } = useBilder();
  const bild = pfad ? bilder?.get(pfad) : undefined;
  const fehlt = !pfad || (!!bilder && !bild);
  // Schon anfragen, während das Verzeichnis der Bilder noch lädt: Bis die
  // Adresse da ist, vergeht am meisten Zeit.
  const adresse = useBildAdresse(fehlt ? null : pfad, vorschau && !offen ? "vorschau" : "ganz");
  const { gast } = useBibliotheksrechte();

  if (fehlt) {
    return (
      <div className={`flex flex-col items-center justify-center gap-1 rounded border border-dashed bg-muted/40 p-4 text-xs text-muted-foreground ${className}`}>
        <ImageOff size={18} aria-hidden />
        {gast ? "Dieses Bild zeigen wir hier nicht." : <>Bild fehlt{pfad && <span className="font-mono break-all">{pfad}</span>}</>}
      </div>
    );
  }

  const src = adresse && (vorschau ? adresse.preview ?? adresse.full : adresse.full ?? adresse.preview);
  return (
    <>
      <button
        type="button"
        onClick={() => setOffen(true)}
        className={`group relative block overflow-hidden rounded border bg-muted/30 ${className}`}
        aria-label={`${alt} gross anzeigen`}
      >
        {src ? (
          <img
            src={src}
            alt={alt}
            width={bild?.width ?? undefined}
            height={bild?.height ?? undefined}
            className="h-auto w-full object-contain"
            loading="lazy"
          />
        ) : (
          <div
            className="w-full animate-pulse bg-muted"
            style={{ aspectRatio: bild?.width && bild.height ? `${bild.width} / ${bild.height}` : "3 / 4" }}
          />
        )}
        <span className="absolute right-1.5 top-1.5 rounded bg-background/80 p-1 opacity-70 group-hover:opacity-100">
          <Maximize2 size={14} aria-hidden />
        </span>
      </button>

      <Dialog open={offen} onOpenChange={(o) => { setOffen(o); if (!o) setVoll(false); }}>
        <DialogContent className="max-w-[96vw] w-[96vw] h-[94dvh] p-2 sm:p-3 flex flex-col gap-2">
          <DialogTitle className="text-sm font-medium pr-8">{beschriftung ?? alt}</DialogTitle>
          <div className="flex-1 min-h-0 overflow-auto rounded bg-muted/30">
            {adresse ? (
              <img
                src={adresse.full ?? adresse.preview ?? undefined}
                alt={alt}
                onClick={() => setVoll((v) => !v)}
                // Bis das ganze Bild geladen ist, steht die Vorschau an seiner Stelle.
                style={voll || !adresse.preview ? undefined : { background: `url("${adresse.preview}") center / contain no-repeat` }}
                className={voll ? "max-w-none cursor-zoom-out" : "h-full w-full object-contain cursor-zoom-in"}
              />
            ) : (
              <div className="h-full w-full animate-pulse bg-muted" />
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            {voll ? "Originalgrösse – zum Verschieben wischen. Tippen passt das Bild wieder ein." : "Tippen zeigt das Bild in Originalgrösse."}
            {bild?.width && bild.height ? ` ${bild.width} × ${bild.height} px.` : ""}
          </p>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Eine Zeile in einer Kartenliste. */
export function KartenZeile({
  karte,
}: {
  karte: { id: string; statement: string; grade: Stufe; status: KartenStatus; level: string | null };
}) {
  return (
    <li>
      <Link
        to={`/intern/bibliothek/karte/${karte.id}`}
        className="flex items-start gap-3 px-3 py-2.5 hover:bg-muted/60"
      >
        <span className="mt-0.5"><StufeAbzeichen stufe={karte.grade} /></span>
        <span className="min-w-0 flex-1">
          <span className="block">{karte.statement}</span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
            {karte.level && <span>{karte.level}</span>}
            <span className="font-mono opacity-70">{karte.id}</span>
            <StatusAbzeichen status={karte.status} />
          </span>
        </span>
      </Link>
    </li>
  );
}
