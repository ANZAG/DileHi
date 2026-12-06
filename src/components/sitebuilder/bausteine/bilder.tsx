import DOMPurify from "dompurify";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { X, ChevronLeft, ChevronRight, ImageOff } from "lucide-react";
import { useRahmentexte, useSprache } from "@/hooks/useSprache";
import { ladeGalerieVon, websiteSchluessel } from "@/daten/website";
import { supabase } from "@/integrations/supabase/client";
import { useSiteImage } from "@/hooks/useSiteImage";
import { SpeicherBild } from "@/components/SpeicherBild";
import { useEinblenden } from "@/lib/einblenden";
import {
  abstandKlasse, breitenKlasse, flaechenKlasse, randAbstand, textKlasse, type Breite,
  type Hintergrund, type Textfarbe,
} from "../gestaltung";
import { Fliesstext, type Gemeinsam, Oberzeile, Rahmen, SeitenBild, UMBRUCH } from "./gemeinsam";
import { fliesstextKlassen } from "./text";

/** Bilder: Einzelbild, zwei Spalten, Fotos mit Kasten oder Karte, Galerie, Logos. */

// ── Einzelbild ──────────────────────────────────────────────────────────────

export function Einzelbild({
  bildSchluessel, bildunterschrift, bildbreite, breite, abstandOben, abstandUnten, abstand,
}: Gemeinsam & {
  bildSchluessel: string;
  bildunterschrift?: string;
  /** Breite des Bildes INNERHALB der Spalte – nicht jede Abbildung verträgt
   *  volle Breite. Hochformate und Tafeln wirken schmaler gesetzt besser, und
   *  im Original ist genau das an einzelnen Stellen so gemacht. */
  bildbreite?: "voll" | "mittel" | "schmal";
}) {
  // Die Werte sind aus den Quellseiten abgemessen, nicht gewaehlt: Die
  // Uniformtafeln stehen dort in `max-w-lg`, das Lederwerkstatt-Bild auf
  // „Fuer Veranstalter" in `max-w-md`.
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

// ── Zwei Spalten ────────────────────────────────────────────────────────────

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
        {/* Auf dem Handy steht das Bild immer oben – zwei Spalten
            nebeneinander gäbe es dort ohnehin nicht, und ein Bild unter dem
            Text wirkt wie ein Nachtrag. */}
        <div className={bildSeite === "rechts" ? "md:order-2" : ""}>
          <SeitenBild schluessel={bildSchluessel} klasse="w-full rounded-lg" beschriftung={bildSchluessel} />
        </div>
        <div className={bildSeite === "rechts" ? "md:order-1" : ""}>{text}</div>
      </div>
    </Rahmen>
  );
}

// ── Bild mit überlagertem Kasten ────────────────────────────────────────────

/**
 * Ein Bild, das bis an den Bildschirmrand läuft, und ein Kasten, der darüber
 * liegt.
 *
 * Das ist die Anordnung, an der jeder Nachbau einer gestalteten Vereinsseite
 * bisher gescheitert ist: Ein Foto nimmt zwei Drittel der Breite und hört
 * nicht am Textrand auf, sondern am Bildschirmrand; darüber schiebt sich eine
 * farbige Fläche mit dem Text, halb auf dem Foto, halb daneben. Aus zwei
 * nebeneinandergestellten Bausteinen entsteht das nicht – dafür müssen beide
 * in derselben Rasterzeile liegen und sich überlappen dürfen.
 *
 * Auf dem Handy gibt es keine Überlappung: Dort steht das Bild oben und der
 * Kasten darunter. Zwei Drittel Breite sind auf einem Telefon kein Drittel
 * mehr, und Text auf einem Foto ist dort nicht lesbar.
 */
export function BildMitKasten({
  bildSchluessel, bildSeite, bandGrund, kastenGrund, rahmen, ueberlappung, inhalt,
  breite, textfarbe, abstandOben, abstandUnten, abstand,
}: Pick<Gemeinsam, "abstandOben" | "abstandUnten" | "abstand"> & {
  /** Wie breit die Inhaltsspalte ist, an der der Kasten rechts abschliesst. */
  breite?: Breite;
  /**
   * Schriftfarbe im Kasten.
   *
   * Ohne Angabe erbt der Text die Farbe, die die Flaeche mitbringt -- bei
   * "Eure Farbe, kraeftig" also `--primary-foreground`. Wer eine Vorlage
   * nachbaut, die dort etwas anderes setzt, waehlt es hier ausdruecklich.
   */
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

  // Die Spalten sind an der Vorlage abgemessen, nicht gewählt: Das Foto endet
  // dort bei rund zwei Dritteln, der Kasten beginnt bei einem Drittel und
  // endet vor dem rechten Rand – er sitzt also weder mittig noch bündig.
  //
  // Alle Schreibweisen stehen ausgeschrieben da, auch die gespiegelten. Das
  // ist keine Umständlichkeit: Tailwind liest den Quelltext und erzeugt nur
  // Klassen, die darin wörtlich vorkommen. Eine Klasse, die erst zur Laufzeit
  // zusammengerechnet wird (`md:col-start-${n}`), gibt es im fertigen
  // Stylesheet nicht – das Raster fiele lautlos in sich zusammen.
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
  // auf Dunkel. Die Ueberschriftengroessen sind die der Vorlage – dieser
  // Baustein kommt nur dort vor, DileHi kennt ihn nicht.
  const text = (
    <Fliesstext
      inhalt={inhalt}
      klassen={fliesstextKlassen(undefined, undefined, {
        aufFarbe: kastenGrund === "akzent" || Boolean(textfarbe),
        vorlage: true,
      })}
    />
  );

  // Der Kasten endet buendig mit der Inhaltsspalte, nicht am Bildschirmrand.
  //
  // An der Vorlage gemessen (1440 px): die Inhaltsspalte laeuft von 180 bis
  // 1260, der farbige Kasten von 750 bis 1260 -- er schliesst also rechts mit
  // dem Text ab. Vorher lag das Raster ueber die ganze Breite, und der Kasten
  // stiess bis an den Rand des Schirms.
  //
  // Das Foto bleibt randlos: Seine Spalte wird mit einem negativen Rand aus
  // der Inhaltsspalte herausgezogen. `--rand` ist der Abstand vom Rand des
  // Schirms bis zum Textanfang, also genau das Stueck, das fehlt.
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
        {/* `min-w-0`: Ein Rasterplatz darf per Vorgabe nicht schmaler werden als
              sein Inhalt (`min-width: auto`). Ohne das trat der Kasten auf dem
              Handy 33 px ueber die Inhaltsspalte hinaus -- sichtbar nur als
              schiefer Rand, weil `overflow-hidden` den Ueberlauf abschnitt. */}
          <div className={`${kastenSpalte} md:row-start-1 relative z-10 px-4 md:px-0 min-w-0`}>
          {/* Die Schriftfarbe steht eine Ebene tiefer als die Flaeche: auf
              demselben Element haetten `text-white` und die Farbe, die
              `flaechenKlasse` mitbringt, dieselbe Spezifitaet -- dann
              entscheidet die Reihenfolge im Stylesheet, und die Wahl im
              Editor bliebe wirkungslos. */}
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

// ── Foto mit Karte darüber ──────────────────────────────────────────────────

/**
 * Ein Foto als Grund des ganzen Abschnitts, darüber eine Karte mit dem Inhalt.
 *
 * So sind sieben der elf Seiten der nachgebauten Vorlage aufgebaut: Das Foto
 * füllt den Abschnitt, ab einer festen Stelle deckt ein Farbband den rechten
 * Teil ab, und rechtsbündig in der Zeile liegt eine Karte – mit Rahmen und
 * einem Saum in ihrer eigenen Farbe, der sie vom Foto absetzt. In der Karte
 * steht der ganze Text der Seite, Tabellen und Bilder eingeschlossen.
 *
 * Anders als `BildMitKasten` ist das Foto hier kein Baustein neben dem
 * Kasten, sondern der Hintergrund dahinter; es reicht also immer genau so
 * weit wie der Abschnitt, egal wie lang der Text in der Karte ist.
 *
 * Masse an der Vorlage gemessen (390 bis 1920 px): Band ab 65 %, Karte 73,6 %
 * der Zeile (halb: 47,2 %), Innenabstand 20/30/60 px, Saum 20 px, oben
 * 4vw (höchstens 54 px) plus 27 px Luft, unten 123 px mehr.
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
  /**
   * Luft unter der Karte. „mehr" (Vorgabe): gut 120 px mehr als oben, wie
   * auf den meisten Seiten der Vorlage; „wie_oben": gleich viel.
   */
  luftUnten?: "mehr" | "wie_oben";
  inhalt: unknown;
  breite?: Breite;
  textfarbe?: Textfarbe;
  /** „gross": Text 16 px und Überschrift 48 px wie auf der Startseite der Vorlage. */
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

// ── Foto neben dem Seitenkopf ───────────────────────────────────────────────

/**
 * Der Seitenanfang mit einem Foto neben Schlagwort und Titel.
 *
 * So beginnen drei Seiten der nachgebauten Vorlage (Startseite, Ernährung,
 * Naalbinding): Direkt unter dem Menü steht auf einer Seite ein Foto, das bis
 * an den Rand des Bildschirms läuft, daneben Schlagwort, grosser Titel und
 * der Text. Kein Titelband darüber.
 *
 * Die Masse stammen aus dem Stylesheet der Vorlage und sind bei 390 bis
 * 1920 px nachgemessen: Die Zeile ist geteilt in ein Drittel (29,666 %) für
 * das Foto und zwei Drittel (64,833 %) für den Text, 5,5 % dazwischen. Das
 * Foto ist um 30vw breiter als seine Spalte und ragt damit bis zum Rand; seine
 * Höhe ergibt sich aus dem Seitenverhältnis. Über dem Schlagwort stehen 8vw
 * Luft plus der Innenabstand der Zeile (höchstens 30 px).
 *
 * Unter 981 px steht alles untereinander, das Foto in der Breite des Textes
 * und höchstens 400 px hoch, der Titel mittig.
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
  /**
   * Grund unter dem Foto, von seiner Spalte bis zum Bildschirmrand. Auf der
   * Startseite der Vorlage ist das Foto kürzer als der Text daneben; darunter
   * liegt ein sandfarbenes Feld statt des Grundes.
   */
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
          // Der Platzhalter im Seitenverhältnis des Fotos der Vorlage (3:2).
          // Seine Beschriftung steht auf der Seite, die sichtbar bleibt – das
          // Foto ragt zur anderen über den Rand hinaus.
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

// ── Galerie ─────────────────────────────────────────────────────────────────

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
        const { data: urlData } = supabase.storage.from("gallery").getPublicUrl(img.storage_path);
        return {
          id: img.id,
          src: urlData.publicUrl,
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
  // (site_text_translations, Art „gallery").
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
        <div
          className="fixed inset-0 z-50 bg-background/95 flex items-center justify-center p-4"
          onClick={() => setLightbox(null)}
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
        </div>
      )}
    </section>
  );
}

// ── Logos (Partner, Sponsoren, Mitgliedschaften) ────────────────────────────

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
      // deshalb hier kein „auto".
      sizes="320px"
      className={`${hoehe} w-auto object-contain opacity-70 grayscale
        hover:opacity-100 hover:grayscale-0 transition-all`}
    />
  );
  if (!ziel) return img;
  return <a href={ziel} target="_blank" rel="noreferrer" title={name}>{img}</a>;
}
