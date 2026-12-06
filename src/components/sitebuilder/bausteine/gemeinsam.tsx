import DOMPurify from "dompurify";
import { useMemo } from "react";
import { ImageOff } from "lucide-react";
import { useSiteImage, useSiteImages } from "@/hooks/useSiteImage";
import { SpeicherBild } from "@/components/SpeicherBild";
import { bildplaetzeAufloesen } from "../bildplaetze";
import {
  abstandKlasse, breitenKlasse, flaechenKlasse, grundKlasse, polsterung, textKlasse,
  type Abstand, type Breite, type Flaeche, type Hintergrund, type Textfarbe,
} from "../gestaltung";

/* Was mehrere Bausteine brauchen: der gemeinsame Rahmen, Bilder, Oberzeile, Fliesstext, Schriftgrade. */

export interface Gemeinsam {
  breite?: Breite;
  abstandOben?: Abstand;
  abstandUnten?: Abstand;
  /** Ältere Seiten kennen nur einen Wert für beide Seiten. */
  abstand?: Abstand;
  textfarbe?: Textfarbe;
  hintergrund?: Hintergrund;
  flaeche?: Flaeche;
}

/** Rahmen um jeden Baustein – Breite, Abstand, Farbe an einer Stelle. */
export function Rahmen({
  breite, abstandOben, abstandUnten, abstand, textfarbe, hintergrund, flaeche, children, className = "",
}: Gemeinsam & { children: React.ReactNode; className?: string }) {
  // Der Hintergrund liegt am Abschnitt, der Inhalt bleibt in seiner Breite –
  // so entstehen farbige Bänder über die ganze Seite.
  if (flaeche === "voll" && hintergrund && hintergrund !== "keine") {
    return (
      <section className={`${flaechenKlasse(hintergrund)} ${abstandKlasse(abstandOben, abstandUnten, abstand)} ${className}`}>
        <div className={`${breitenKlasse(breite)} ${textKlasse(textfarbe)}`}>{children}</div>
      </section>
    );
  }

  return (
    <section className={`${breitenKlasse(breite)} ${abstandKlasse(abstandOben, abstandUnten, abstand)} ${className}`}>
      <div className={`${grundKlasse(hintergrund)} ${polsterung(hintergrund)} ${textKlasse(textfarbe)}`}>
        {children}
      </div>
    </section>
  );
}

/**
 * Ein Bild aus der Bildverwaltung – und wenn dort noch keines liegt, ein
 * sichtbarer Platzhalter statt nichts.
 *
 * Ein leeres `<img src="">` fällt auf null Höhe zusammen, und die Seite sieht
 * aus, als wären nie Bilder vorgesehen. Der Platzhalter nennt, was hier
 * hingehört, damit beim Hochladen klar ist, welches Foto an welche Stelle soll.
 */
export function SeitenBild({
  schluessel, klasse, verhaeltnis, beschriftung,
}: {
  schluessel: string;
  klasse?: string;
  /** Seitenverhältnis des Platzhalters. Ein echtes Bild bringt seines mit. */
  verhaeltnis?: string;
  /** Was hier hingehört. Steht im Platzhalter. */
  beschriftung?: string;
}) {
  const bild = useSiteImage(schluessel ?? "");
  if (bild.src) {
    // Alle Aufrufer setzen die Breite über die Klasse (w-full) – deshalb
    // darf `sizes` hier „auto“ sein.
    return <SpeicherBild bild={bild} className={klasse} loading="lazy" sizes="auto, 100vw" />;
  }
  return (
    <div
      role="img"
      aria-label={beschriftung ? `Platzhalter für ein Bild: ${beschriftung}` : "Platzhalter für ein Bild"}
      className={`${klasse ?? ""} ${verhaeltnis ?? "aspect-[3/2]"} flex flex-col items-center justify-center gap-2 border border-dashed border-muted-foreground/30 bg-muted/60 text-muted-foreground`}
    >
      <ImageOff className="h-6 w-6 opacity-40" aria-hidden />
      {beschriftung && <span className="px-3 text-center text-xs leading-snug">{beschriftung}</span>}
    </div>
  );
}

/**
 * Die Oberzeile über einer Überschrift: ein kurzes Schlagwort in Kapitälchen.
 * Es gliedert eine lange Seite in Kapitel, ohne zweite Überschriftenebene.
 * Ohne Text erscheint nichts.
 */
export function Oberzeile({ text, mitte, strich, vorlage, unten }: {
  text?: string; mitte?: boolean; strich?: boolean;
  /** Die Form der nachgebauten Vorlage: Wort und schwarze Linie bis zum Spaltenende. */
  vorlage?: boolean;
  /** Nur in der Form der Vorlage: eigener Abstand zur Überschrift darunter. */
  unten?: string;
}) {
  const leer = !text?.trim();

  // Masse aus der Vorlage. Ohne Wort bleibt die Linie allein stehen – so
  // beginnen dort die Seiten ohne Schlagwort.
  if (vorlage) {
    if (leer && !strich) return null;
    return (
      <div className={`flex min-h-[23px] items-center gap-8 ${unten ?? (leer ? "mb-[30px]" : "mb-[30px] min-[981px]:mb-[23px]")}`}>
        {/* Jede Linie bleibt mindestens 76 px lang; auf dem Telefon bricht
            das Wort dafür um, wie in der Vorlage. */}
        {mitte && strich && <span aria-hidden className="h-px min-w-[76px] flex-1 bg-black" />}
        {!leer && (
          // Darf umbrechen: Ein langes Schlagwort passt auf dem Telefon nicht
          // in die schmale Titelspalte und schöbe sonst die ganze Seite auf.
          <span className={`min-w-0 text-sm font-bold uppercase tracking-[1px] leading-[1.4] text-primary ${mitte ? "text-center" : ""}`}>
            {text}
          </span>
        )}
        {strich && <span aria-hidden className={`h-px flex-1 bg-black ${mitte ? "min-w-[76px]" : ""}`} />}
      </div>
    );
  }

  if (leer) return null;
  const wort = "text-sm font-bold uppercase tracking-[0.08em] leading-[1.4] text-primary";

  if (!strich) {
    return <p className={`${wort} mb-2 ${mitte ? "text-center" : ""}`}>{text}</p>;
  }

  // Die Linie zieht eine waagerechte Kante über die Seite, an der das Auge
  // die Kapitelanfänge findet, auch wenn das Schlagwort kurz ist.
  return (
    <div className={`flex items-center gap-4 mb-2 ${mitte ? "justify-center" : ""}`} aria-hidden={false}>
      {mitte && <span aria-hidden className="h-px flex-1 bg-primary/40" />}
      <span className={wort}>{text}</span>
      <span aria-hidden className="h-px flex-1 bg-primary/40" />
    </div>
  );
}

/**
 * Fliesstext, egal ob er als HTML-Zeichenkette oder als React-Baum ankommt:
 * Puck reicht ihn im Editor als Baum durch, in der Datenbank liegt er als
 * Zeichenkette.
 */
export function Fliesstext({ inhalt, klassen }: { inhalt: unknown; klassen: string }) {
  if (typeof inhalt !== "string") {
    return <div className={klassen}>{(inhalt as React.ReactNode) ?? null}</div>;
  }
  // Nur Texte mit Bildplätzen brauchen die Bildertabelle.
  if (inhalt.includes("data-bild")) {
    return <FliesstextMitBildern html={DOMPurify.sanitize(inhalt)} klassen={klassen} />;
  }
  return <div className={klassen} dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(inhalt) }} />;
}

/**
 * Fliesstext mit Bildern darin – in Tabellen oder vom Text umflossen.
 *
 * Löst die Bildplätze `<img data-bild="…">` im Text auf: Ist ein Bild
 * hinterlegt, bekommt das <img> seine Adresse, sonst steht ein gestrichelter
 * Platzhalter in derselben Grösse da.
 */
export function FliesstextMitBildern({ html, klassen }: { html: string; klassen: string }) {
  const { data: bilder } = useSiteImages();
  const fertig = useMemo(() => bildplaetzeAufloesen(html, bilder ?? {}), [html, bilder]);
  // Noch einmal gereinigt: Die eingesetzten Adressen kommen aus der
  // Datenbank, und es soll keine Stelle geben, an der HTML ungeprüft landet.
  return <div className={klassen} dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(fertig) }} />;
}

/**
 * Umbruch für grosse Überschriften: Ein langes deutsches Wort passt auf dem
 * Telefon in keine Spalte und schöbe sonst die ganze Seite seitlich auf.
 * `hyphens-auto` trennt nach den Regeln der Sprache aus `<html lang>`.
 */
export const UMBRUCH = "break-words hyphens-auto";

/**
 * Die Schriftgrade der Überschriften.
 *
 * Die grösste Stufe wird nicht fett: Eine Auszeichnungsschrift wie Antic
 * Didone lebt vom Wechsel dünner und dicker Striche, und `font-bold` walzt
 * den über 36 px platt.
 */
export const SCHRIFTGRAD = {
  riesig: `text-4xl md:text-6xl lg:text-7xl font-medium leading-[1.15] ${UMBRUCH}`,
  gross: `text-3xl md:text-4xl font-bold ${UMBRUCH}`,
  mittel: `text-2xl font-bold ${UMBRUCH}`,
  klein: `text-xl font-bold ${UMBRUCH}`,
} as const;
