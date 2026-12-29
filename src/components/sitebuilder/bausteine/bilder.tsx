import DOMPurify from "dompurify";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { X, ChevronLeft, ChevronRight, ImageOff } from "lucide-react";
import { useRahmentexte, useSprache } from "@/hooks/useSprache";
import { ladeGalerieVon, websiteSchluessel } from "@/daten/website";
import { useSiteImage } from "@/hooks/useSiteImage";
import { SpeicherBild } from "@/components/SpeicherBild";
import { useEinblenden } from "@/lib/einblenden";
import {
  abstandKlasse, breitenKlasse, flaechenKlasse, randAbstand, textKlasse, type Breite,
  type Hintergrund, type Textfarbe,
} from "../gestaltung";
import { Fliesstext, type Gemeinsam, Oberzeile, Rahmen, SeitenBild, UMBRUCH } from "./gemeinsam";
import { fliesstextKlassen } from "./text";
import { sicheresZiel } from "@/lib/linkziel";
import { galerieAdresse } from "@/daten/ablage";

/* Bilder: Einzelbild, zwei Spalten, Fotos mit Kasten oder Karte, Galerie, Logos. */

export function Einzelbild({
  bildSchluessel, bildunterschrift, bildbreite, breite, abstandOben, abstandUnten, abstand,
}: Gemeinsam & {
  bildSchluessel: string;
  bildunterschrift?: string;
  /** Breite des Bildes innerhalb der Spalte – Hochformate und Tafeln wirken schmaler gesetzt besser. */
  bildbreite?: "voll" | "mittel" | "schmal";
}) {
  const grenze =
    bildbreite === "mittel" ? "max-w-lg mx-auto"
    : bildbreite === "schmal" ? "max-w-md mx-auto"
    : "";
  return (
    <figure className={`${breitenKlasse(breite)} ${abstandKlasse(abstandOben, abstandUnten, abstand ?? "klein")}`}>
      <div className={`rounded-lg overflow-hidden ${grenze}`}>
        <SeitenBild
          schluessel={bildSchluessel}
          klasse="w-full h-auto object-cover"
          beschriftung={bildunterschrift || bildSchluessel}
        />
      </div>
      {bildunterschrift && (
        <figcaption className={`text-xs text-muted-foreground mt-2 italic ${grenze}`}>
          {bildunterschrift}
        </figcaption>
      )}
    </figure>
  );
}

export function ZweiSpalten({
  inhalt, bildSchluessel, bildSeite, ...rest
}: Gemeinsam & { inhalt: unknown; bildSchluessel: string; bildSeite: "links" | "rechts" }) {
  const text =
    typeof inhalt === "string" ? (
      <div
        className="prose prose-sm dark:prose-invert max-w-none prose-headings:font-serif prose-p:text-muted-foreground"
        dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(inhalt) }}
      />
    ) : (
      <div className="prose prose-sm dark:prose-invert max-w-none">{(inhalt as React.ReactNode) ?? null}</div>
    );

  return (
    <Rahmen {...rest} breite={rest.breite ?? "breit"}>
      <div className="grid md:grid-cols-2 gap-6 items-center">
        {/* Auf dem Handy steht das Bild immer oben: Unter dem Text wirkt es
            wie ein Nachtrag. */}
        <div className={bildSeite === "rechts" ? "md:order-2" : ""}>
          <SeitenBild schluessel={bildSchluessel} klasse="w-full rounded-lg" beschriftung={bildSchluessel} />
        </div>
        <div className={bildSeite === "rechts" ? "md:order-1" : ""}>{text}</div>
      </div>
    </Rahmen>
  );
}

/**
 * Ein Bild, das bis an den Bildschirmrand läuft, und ein farbiger Kasten mit
 * Text, der halb darüber liegt.
 *
 * Aus zwei nebeneinandergestellten Bausteinen entsteht das nicht – beide
 * müssen in derselben Rasterzeile liegen und sich überlappen dürfen. Auf dem
 * Handy steht das Bild oben und der Kasten darunter, weil Text auf einem Foto
 * dort nicht lesbar ist.
 */
export function BildMitKasten({
  bildSchluessel, bildSeite, bandGrund, kastenGrund, rahmen, ueberlappung, inhalt,
  breite, textfarbe, abstandOben, abstandUnten, abstand,
}: Pick<Gemeinsam, "abstandOben" | "abstandUnten" | "abstand"> & {
  /** Wie breit die Inhaltsspalte ist, an der der Kasten rechts abschliesst. */
  breite?: Breite;
  /** Schriftfarbe im Kasten; ohne Angabe die Farbe, die die Flaeche mitbringt. */
  textfarbe?: Textfarbe;
  bildSchluessel: string;
  bildSeite: "links" | "rechts";
  /** Der Grund hinter allem, über die ganze Breite. */
  bandGrund?: Hintergrund;
  /** Der Grund des Kastens, der auf dem Bild liegt. */
  kastenGrund?: Hintergrund;
  /** Zweite, dünne Linie innerhalb des Kastens. */
  rahmen?: boolean;
  ueberlappung?: "ohne" | "leicht" | "stark";
  inhalt: unknown;
}) {
  const links = bildSeite !== "rechts";
  const stufe = ueberlappung ?? "leicht";

  // Alle Klassen stehen ausgeschrieben da, auch die gespiegelten: Tailwind
  // erzeugt nur Klassen, die wörtlich im Quelltext vorkommen. Eine zur Laufzeit
  // zusammengesetzte (`md:col-start-${n}`) fehlte im Stylesheet.
  const raster = {
    links: {
      ohne:   { bild: "md:col-start-1 md:col-end-8",  kasten: "md:col-start-8 md:col-end-13" },
      leicht: { bild: "md:col-start-1 md:col-end-9",  kasten: "md:col-start-7 md:col-end-13" },
      stark:  { bild: "md:col-start-1 md:col-end-10", kasten: "md:col-start-4 md:col-end-12" },
    },
    rechts: {
      ohne:   { bild: "md:col-start-6 md:col-end-13", kasten: "md:col-start-1 md:col-end-6" },
      leicht: { bild: "md:col-start-5 md:col-end-13", kasten: "md:col-start-1 md:col-end-7" },
      stark:  { bild: "md:col-start-4 md:col-end-13", kasten: "md:col-start-2 md:col-end-10" },
    },
  }[links ? "links" : "rechts"][stufe];

  const bildSpalte = raster.bild;
  const kastenSpalte = raster.kasten;

  // Auf kraeftigem Grund erbt der Text dessen Farbe, sonst stuende er dunkel
  // auf Dunkel.
  const text = (
    <Fliesstext
      inhalt={inhalt}
      klassen={fliesstextKlassen(undefined, undefined, {
        aufFarbe: kastenGrund === "akzent" || Boolean(textfarbe),
        vorlage: true,
      })}
    />
  );

  // Der Kasten endet buendig mit der Inhaltsspalte; das Foto wird mit einem
  // negativen Rand bis an den Schirmrand gezogen. `--rand` ist der Abstand vom
  // Rand des Schirms bis zum Textanfang.
  const rand = { "--rand": randAbstand(breite ?? "breit") } as React.CSSProperties;
  const bildRandlos = links ? "md:-ml-[var(--rand)]" : "md:-mr-[var(--rand)]";

  return (
    <section
      style={rand}
      className={`overflow-hidden ${flaechenKlasse(bandGrund)} ${abstandKlasse(abstandOben, abstandUnten, abstand)}`}
    >
      <div className={breitenKlasse(breite ?? "breit")}>
      <div className="grid gap-6 md:grid-cols-12 md:items-center md:gap-0">
        <div className={`${bildSpalte} ${bildRandlos} md:row-start-1 min-w-0`}>
          <SeitenBild
            schluessel={bildSchluessel}
            klasse="w-full h-auto object-cover"
            verhaeltnis="aspect-[4/3]"
            beschriftung={bildSchluessel}
          />
        </div>
        {/* `min-w-0`: Ein Rasterplatz wird per Vorgabe nicht schmaler als
              sein Inhalt (`min-width: auto`), und der Kasten traete auf dem
              Handy ueber die Inhaltsspalte hinaus. */}
          <div className={`${kastenSpalte} md:row-start-1 relative z-10 px-4 md:px-0 min-w-0`}>
          {/* Die Schriftfarbe steht eine Ebene tiefer als die Flaeche: Auf
              demselben Element haette sie dieselbe Spezifitaet wie die Farbe
              aus `flaechenKlasse`, und die Reihenfolge im Stylesheet entschiede. */}
          <div className={`${flaechenKlasse(kastenGrund)} p-6 md:p-10`}>
            <div className={textfarbe ? textKlasse(textfarbe) : ""}>
            {rahmen ? (
              <div className={`border p-5 md:p-8 ${kastenGrund === "akzent" ? "border-current/30" : "border-foreground/20"}`}>{text}</div>
            ) : (
              text
            )}
            </div>
          </div>
        </div>
      </div>
      </div>
    </section>
  );
}

/**
 * Ein Foto als Grund des ganzen Abschnitts, darüber rechtsbündig eine Karte
 * mit dem Inhalt; ab einer festen Stelle deckt ein Farbband das Foto ab.
 *
 * Anders als bei `BildMitKasten` ist das Foto der Hintergrund und reicht immer
 * so weit wie der Abschnitt, egal wie lang der Text in der Karte ist. Die
 * Masse stammen aus der nachgebauten Vorlage.
 */
export function FotoMitKarte({
  bildSchluessel, bandAb, bandGrund, grund, karteGrund, karteBreite, rahmen, saum,
  inhalt, breite, textfarbe, luftUnten, schrift,
}: {
  bildSchluessel: string;
  /** Ab wie viel Prozent der Breite das Band das Foto abdeckt. */
  bandAb?: number;
  bandGrund?: Hintergrund;
  /** Grund des Abschnitts, sichtbar solange kein Foto hinterlegt ist. */
  grund?: Hintergrund;
  karteGrund?: Hintergrund;
  karteBreite?: "halb" | "dreiviertel";
  /** Feiner schwarzer Rahmen um die Karte. */
  rahmen?: boolean;
  /** 20 px Rand in der Farbe der Karte, der sie vom Foto absetzt. */
  saum?: boolean;
  /** Luft unter der Karte. „mehr“ (Vorgabe): gut 120 px mehr als oben; „wie_oben“: gleich viel. */
  luftUnten?: "mehr" | "wie_oben";
  inhalt: unknown;
  breite?: Breite;
  textfarbe?: Textfarbe;
  /** „gross“: Text 16 px und Überschrift 48 px wie auf der Startseite der Vorlage. */
  schrift?: "normal" | "gross";
}) {
  const foto = useSiteImage(bildSchluessel ?? "");
  const ab = Math.min(100, Math.max(0, Number(bandAb ?? 65)));
  const karte = karteGrund ?? "karte";
  const saumFarbe = karte === "akzent" ? "hsl(var(--primary))" : karte === "gedaempft" ? "hsl(var(--muted))" : "hsl(var(--card))";

  return (
    <section
      className={`relative overflow-hidden ${flaechenKlasse(grund ?? "karte")} pt-[80px] min-[981px]:pt-[calc(min(4vw,54px)+27px)] ${
        luftUnten === "wie_oben"
          ? "pb-[80px] min-[981px]:pb-[calc(min(4vw,54px)+27px)]"
          : "pb-[173px] min-[981px]:pb-[calc(min(4vw,54px)+123px)]"
      }`}
    >
      {foto.src ? (
        <SpeicherBild bild={foto} className="absolute inset-0 h-full w-full object-cover" loading="lazy" sizes="auto, 100vw" />
      ) : (
        // Ohne Foto ein Platzhalter nur dort, wo das Foto zu sehen wäre, und
        // die Beschriftung oben links – mittig läge sie hinter der Karte.
        <div
          role="img"
          aria-label={`Platzhalter für ein Bild: ${bildSchluessel}`}
          className="absolute inset-y-0 left-0 border border-dashed border-muted-foreground/30 bg-muted/60"
          style={{ width: bandGrund && bandGrund !== "keine" ? `${ab}%` : "100%" }}
        >
          <span className="absolute left-4 top-6 flex items-center gap-2 text-xs text-muted-foreground">
            <ImageOff className="h-4 w-4 opacity-40" aria-hidden />
            {bildSchluessel}
          </span>
        </div>
      )}
      {bandGrund && bandGrund !== "keine" && (
        <div aria-hidden className={`absolute inset-y-0 right-0 ${flaechenKlasse(bandGrund)}`} style={{ left: `${ab}%` }} />
      )}
      <div className={`relative ${breitenKlasse(breite ?? "sehr_breit")}`}>
        <div className="flex justify-end">
          <div
            className={`w-full min-w-0 ${karteBreite === "halb" ? "min-[981px]:w-[47.2%]" : "min-[981px]:w-[73.6%]"} ${flaechenKlasse(karte)} ${rahmen ? "border border-black" : ""} p-5 md:p-[30px] min-[981px]:p-[60px]`}
            style={saum ? { boxShadow: `0 0 0 20px ${saumFarbe}` } : undefined}
          >
            <div className={textfarbe ? textKlasse(textfarbe) : ""}>
              <Fliesstext
                inhalt={inhalt}
                klassen={fliesstextKlassen(undefined, undefined, {
                  karte: true,
                  gross: schrift === "gross",
                  aufFarbe: karte === "akzent" || Boolean(textfarbe),
                })}
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * Der Seitenanfang ohne Titelband: ein Foto, das bis an den Bildschirmrand
 * läuft, daneben Schlagwort, grosser Titel und Text.
 *
 * Die Masse stammen aus der nachgebauten Vorlage. Das Foto ist um 30vw breiter
 * als seine Spalte und ragt damit bis zum Rand. Unter 981 px steht alles
 * untereinander, das Foto höchstens 400 px hoch.
 */
export function FotoNebenKopf({
  bildSchluessel, bildSeite, oberzeile, oberzeileStrich, ueberschrift, inhalt,
  grund, bildGrund, textMittig, luftUnten, breite, textfarbe,
}: {
  bildSchluessel: string;
  bildSeite?: "links" | "rechts";
  oberzeile?: string;
  oberzeileStrich?: boolean;
  ueberschrift: string;
  inhalt?: unknown;
  /** Grund des ganzen Abschnitts. */
  grund?: Hintergrund;
  /** Grund unter dem Foto, von seiner Spalte bis zum Bildschirmrand – sichtbar, wo das Foto kürzer ist als der Text. */
  bildGrund?: Hintergrund;
  /** Auf schmalen Schirmen auch den Text mittig setzen, nicht nur den Titel. */
  textMittig?: boolean;
  /** Luft unter dem Text in Pixeln (ab 981 px, ohne den Innenabstand der Zeile). */
  luftUnten?: number;
  breite?: Breite;
  textfarbe?: Textfarbe;
}) {
  const foto = useSiteImage(bildSchluessel ?? "");
  const rechts = bildSeite === "rechts";
  const unten = Math.max(0, Number(luftUnten ?? 60));
  const mittig = textMittig ? "max-[980px]:text-center" : "";

  const fotoSpalte = (
    <div
      className={`relative min-w-0 min-[981px]:w-[29.666%] min-[981px]:shrink-0 ${
        // Steht das Foto rechts, kommt es auf dem Telefon nach dem Text.
        rechts ? "pt-[30px] min-[981px]:pt-0" : ""
      }`}
    >
      {bildGrund && bildGrund !== "keine" && (
        <div
          aria-hidden
          className={`absolute inset-y-0 hidden w-screen min-[981px]:block ${rechts ? "left-0" : "right-0"} ${flaechenKlasse(bildGrund)}`}
        />
      )}
      <div
        className={`relative ${mittig} min-[981px]:w-[calc(100%+30vw)] ${
          rechts ? "min-[981px]:-mr-[30vw]" : "min-[981px]:-ml-[30vw]"
        }`}
      >
        {foto.src ? (
          <SpeicherBild
            bild={foto}
            // Am Rechner ragt das Foto über die Spalte hinaus: gut 30 % plus
            // 30 vw. Auf dem Handy höchstens so breit wie der Bildschirm.
            sizes="(min-width: 981px) 60vw, 100vw"
            className="inline-block h-auto max-h-[400px] w-auto max-w-full align-top min-[981px]:block min-[981px]:max-h-none min-[981px]:w-full"
          />
        ) : (
          // Die Beschriftung steht auf der Seite, die sichtbar bleibt – zur
          // anderen ragt das Foto über den Rand hinaus.
          <div
            role="img"
            aria-label={`Platzhalter für ein Bild: ${bildSchluessel}`}
            className="relative inline-block aspect-[3/2] w-full max-w-[600px] border border-dashed border-muted-foreground/30 bg-muted/60 align-top min-[981px]:block min-[981px]:max-w-none"
          >
            <span className={`absolute top-4 flex items-center gap-2 text-xs text-muted-foreground ${rechts ? "left-4" : "right-4"}`}>
              <ImageOff className="h-4 w-4 opacity-40" aria-hidden />
              {bildSchluessel}
            </span>
          </div>
        )}
      </div>
    </div>
  );

  const textSpalte = (
    <div
      className={`relative min-w-0 min-[981px]:w-[64.833%] ${
        rechts ? "pt-[calc(8vw+30px)]" : "pt-[60px]"
      } pb-[30px] min-[981px]:pt-[calc(8vw+min(2.15vw,30px))] min-[981px]:pb-[calc(var(--luft-unten)+min(2.15vw,30px))]`}
    >
      <Oberzeile
        text={oberzeile}
        strich={oberzeileStrich}
        vorlage
        unten="mb-[30px] min-[981px]:mb-[min(2.25vw,30px)]"
      />
      <h1
        className={`font-serif font-normal text-[24px] md:text-[40px] min-[981px]:text-[72px] leading-[1.35] pb-[10px] text-center min-[981px]:text-left ${UMBRUCH} ${textKlasse(textfarbe)}`}
      >
        {ueberschrift}
      </h1>
      {Boolean(inhalt) && (
        <div className={`mt-[60px] min-[981px]:mt-[calc(min(2.15vw,30px)+min(2.25vw,30px)-1px)] ${mittig}`}>
          <Fliesstext inhalt={inhalt} klassen={fliesstextKlassen(undefined, undefined, { lesetext: "normal" })} />
        </div>
      )}
    </div>
  );

  return (
    <section
      className={`relative overflow-hidden ${flaechenKlasse(grund ?? "karte")}`}
      style={{ "--luft-unten": `${unten}px` } as React.CSSProperties}
    >
      <div className={`${breitenKlasse(breite ?? "sehr_breit")} min-[981px]:flex min-[981px]:gap-[5.5%]`}>
        {rechts ? <>{textSpalte}{fotoSpalte}</> : <>{fotoSpalte}{textSpalte}</>}
      </div>
    </section>
  );
}

/** Eine Kachel der Galerie, gestaffelt eingeblendet. */
function GalerieKachel({ children, verzoegerung, onClick }: {
  children: React.ReactNode; verzoegerung: number; onClick: () => void;
}) {
  const [ref, klasse] = useEinblenden<HTMLButtonElement>();
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      style={{ animationDelay: `${verzoegerung}ms` }}
      className={`aspect-[4/3] rounded-lg overflow-hidden group cursor-pointer ${klasse}`}
    >
      {children}
    </button>
  );
}

export function Galerie({
  epoche, ueberschrift, spalten, breite, abstandOben, abstandUnten, abstand,
}: Gemeinsam & { epoche: string; ueberschrift?: string; spalten?: "zwei" | "drei" | "vier" }) {
  const [lightbox, setLightbox] = useState<number | null>(null);
  const { t } = useSprache();
  const uebersetzt = useRahmentexte();

  const { data: roh = [] } = useQuery({
    queryKey: websiteSchluessel.galerieIn(epoche),
    queryFn: async () => {
      const data = await ladeGalerieVon(epoche);
      return data.map((img) => {
        return {
          id: img.id,
          src: galerieAdresse(img.storage_path),
          alt: img.alt_text || "",
          breite: img.breite,
          hoehe: img.hoehe,
          fassungen: img.fassungen,
          zeigeUnterschrift: img.show_subtitle ?? false,
        };
      });
    },
    enabled: !!epoche,
  });
  // Die Bildbeschreibung in der Sprache der Seite, wenn es eine gibt
  // (site_text_translations, Art „gallery“).
  const bilder = useMemo(
    () => roh.map((b) => ({ ...b, alt: uebersetzt[`gallery:${b.id}`] ?? b.alt })),
    [roh, uebersetzt],
  );

  const raster =
    spalten === "vier"
      ? "grid-cols-2 sm:grid-cols-4"
      : spalten === "zwei"
        ? "grid-cols-2"
        : "grid-cols-2 sm:grid-cols-3";

  const blaettern = (richtung: number) =>
    setLightbox((i) => (i === null ? null : (i + richtung + bilder.length) % bilder.length));

  return (
    <section className={`${breitenKlasse(breite)} ${abstandKlasse(abstandOben, abstandUnten, abstand)}`}>
      {ueberschrift && <h2 className="font-serif text-2xl font-semibold mb-6">{ueberschrift}</h2>}

      {bilder.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t.galerieLeer}</p>
      ) : (
        <div className={`grid ${raster} gap-3`}>
          {bilder.map((b, i) => (
            <GalerieKachel
              key={b.src}
              verzoegerung={i * 50}
              onClick={() => setLightbox(i)}
            >
              <SpeicherBild
                bild={b}
                loading="lazy"
                sizes="auto, (min-width: 640px) 33vw, 50vw"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
            </GalerieKachel>
          ))}
        </div>
      )}

      {lightbox !== null && bilder[lightbox] && (
        <dialog
          ref={(d) => { if (d && !d.open) d.showModal(); }}
          onClose={() => setLightbox(null)}
          onClick={(e) => e.currentTarget.close()}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") blaettern(-1);
            if (e.key === "ArrowRight") blaettern(1);
          }}
          aria-label={bilder[lightbox].alt || ueberschrift}
          className="fixed inset-0 m-0 flex h-full max-h-none w-full max-w-none items-center justify-center bg-background/95 p-4"
        >
          <button className="absolute top-4 right-4 text-foreground p-2 z-10" aria-label={t.schliessen}>
            <X size={28} />
          </button>
          {bilder.length > 1 && (
            <>
              <button
                onClick={(e) => { e.stopPropagation(); blaettern(-1); }}
                className="absolute left-4 p-2 rounded-full bg-background/80 hover:bg-background text-foreground transition-colors"
                aria-label={t.vorherigesBild}
              >
                <ChevronLeft size={32} />
              </button>
              <button
                onClick={(e) => { e.stopPropagation(); blaettern(1); }}
                className="absolute right-4 p-2 rounded-full bg-background/80 hover:bg-background text-foreground transition-colors"
                aria-label={t.naechstesBild}
              >
                <ChevronRight size={32} />
              </button>
            </>
          )}
          <div className="flex flex-col items-center max-w-full" onClick={(e) => e.stopPropagation()}>
            <img
              src={bilder[lightbox].src}
              alt={bilder[lightbox].alt}
              className="max-h-[80vh] max-w-full rounded-lg object-contain"
            />
            {bilder[lightbox].zeigeUnterschrift && bilder[lightbox].alt && (
              <p className="mt-3 text-sm text-muted-foreground text-center max-w-xl">
                {bilder[lightbox].alt}
              </p>
            )}
          </div>
        </dialog>
      )}
    </section>
  );
}

export function Logos({
  ueberschrift, logos, groesse, breite, abstandOben, abstandUnten, abstand,
}: Gemeinsam & {
  ueberschrift?: string;
  logos: { bildSchluessel: string; name: string; ziel?: string }[];
  groesse: "klein" | "mittel" | "gross";
}) {
  const liste = (logos ?? []).filter((l) => l.bildSchluessel);
  if (liste.length === 0) return null;
  const hoehen = { klein: "h-10", mittel: "h-16", gross: "h-24" };

  return (
    <section className={`${breitenKlasse(breite ?? "breit")} ${abstandKlasse(abstandOben, abstandUnten, abstand)}`}>
      {ueberschrift && (
        <h2 className="font-serif text-2xl font-semibold mb-6 text-center">{ueberschrift}</h2>
      )}
      <div className="flex flex-wrap items-center justify-center gap-8">
        {liste.map((l, i) => (
          <LogoBild key={i} {...l} hoehe={hoehen[groesse] ?? hoehen.mittel} />
        ))}
      </div>
    </section>
  );
}

function LogoBild({ bildSchluessel, name, ziel, hoehe }: {
  bildSchluessel: string; name: string; ziel?: string; hoehe: string;
}) {
  const bild = useSiteImage(bildSchluessel);
  // Graustufen und volle Farbe beim Überfahren: So wirken Logos verschiedener
  // Herkunft nebeneinander ruhig, statt jedes für sich um Aufmerksamkeit zu
  // kämpfen.
  const img = (
    <SpeicherBild
      bild={bild}
      alt={name || bild.alt}
      loading="lazy"
      // Logos stehen klein in einer Reihe; die Breite kommt vom Bild selbst,
      // deshalb hier kein „auto“.
      sizes="320px"
      className={`${hoehe} w-auto object-contain opacity-70 grayscale
        hover:opacity-100 hover:grayscale-0 transition-all`}
    />
  );
  const sicher = sicheresZiel(ziel);
  if (!sicher) return img;
  return <a href={sicher} target="_blank" rel="noreferrer" title={name}>{img}</a>;
}
