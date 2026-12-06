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

/** Was mehrere Bausteine brauchen: der gemeinsame Rahmen, Bilder aus der Bildverwaltung, Einblenden. */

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
  // Über die ganze Breite: Der Hintergrund liegt am Abschnitt, der Inhalt
  // bleibt in seiner Breite. So entstehen die farbigen Bänder, aus denen die
  // Startseite besteht.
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

// ── Bilder ──────────────────────────────────────────────────────────────────

/**
 * Ein Bild aus der Bildverwaltung – und wenn dort noch keines liegt, ein
 * sichtbarer Platzhalter statt nichts.
 *
 * Vorher stand an diesen Stellen ein blankes `<img src="">`. Das zeigt kein
 * Browser als Lücke an, sondern als gar nichts: Das Element fällt auf null
 * Höhe zusammen. Wer eine Seite zusammenstellt, bevor die Fotos da sind, sieht
 * deshalb keine Seite mit fehlenden Bildern, sondern eine Seite, auf der nie
 * welche vorgesehen waren – und wundert sich, warum sie so leer wirkt.
 *
 * Beim Nachbau der Vuozvolc-Seiten waren das 92 unsichtbare Löcher, und sie
 * waren der grösste Einzelgrund, warum der Nachbau nichts mit der Vorlage zu
 * tun hatte. Der Platzhalter nennt deshalb auch, was hier hingehört: Sonst
 * weiss beim Hochladen niemand mehr, welches Foto an welche Stelle wollte.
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
    // darf `sizes` hier „auto" sein.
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

// ── Seitenkopf ohne Bild ────────────────────────────────────────────────────

/**
 * Der Kopf einer Seite, die kein Titelbild hat.
 *
 * „Für Veranstalter" beginnt mit einem farbigen Band ueber die ganze Breite,
 * darin mittig Ueberschrift und Anriss; „Ueber uns" beginnt schlicht mit der
 * Ueberschrift. Beides ist derselbe Baustein – mit und ohne Hintergrund.
 *
 * Als eigener Baustein und nicht als Ueberschrift plus Textabschnitt: Die
 * beiden waeren zwei Abschnitte mit je eigenem Abstand, und das farbige Band
 * risse zwischen ihnen auf.
 */
/**
 * Die Oberzeile über einer Überschrift.
 *
 * Ein kurzes Schlagwort in Kapitälchen, darunter die Überschrift. Kostet zwei
 * Zeilen und trägt viel: Es gliedert eine lange Seite in Kapitel, ohne dass
 * dafür eine zweite Überschriftenebene nötig wäre.
 *
 * Leer bleibt leer – kein Platzhalter, keine Lücke.
 */
export function Oberzeile({ text, mitte, strich, vorlage, unten }: {
  text?: string; mitte?: boolean; strich?: boolean;
  /** Die Form der nachgebauten Vorlage, siehe unten. */
  vorlage?: boolean;
  /** Nur in der Form der Vorlage: eigener Abstand zur Überschrift darunter. */
  unten?: string;
}) {
  const leer = !text?.trim();

  // Die Form der Vorlage, an ihr gemessen: eine 23 px hohe Zeile, das Wort
  // 14 px fett und um 1 px gesperrt, 32 px Luecke, dann eine schwarze Linie
  // bis zum Ende der Spalte. Ohne Wort bleibt die Linie allein stehen – so
  // beginnen dort die Seiten ohne Schlagwort.
  if (vorlage) {
    if (leer && !strich) return null;
    return (
      <div className={`flex min-h-[23px] items-center gap-8 ${unten ?? (leer ? "mb-[30px]" : "mb-[30px] min-[981px]:mb-[23px]")}`}>
        {/* Mittig steht die Linie auf beiden Seiten. Jede bleibt mindestens
            76 px lang; auf dem Telefon bricht das Wort dafür um – bei 390 px
            misst es in der Vorlage 96 px Breite, in zwei Zeilen. */}
        {mitte && strich && <span aria-hidden className="h-px min-w-[76px] flex-1 bg-black" />}
        {!leer && (
          // Darf umbrechen: Ein langes Schlagwort passt auf dem Telefon nicht
          // in die schmale Titelspalte und schob sonst die ganze Seite auf.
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

  // Der Strich neben dem Schlagwort.
  //
  // Eine Linie, die vom Wort bis zum Rand der Textspalte läuft – links
  // ausgerichtet nur rechts vom Wort, mittig auf beiden Seiten. Das ist keine
  // Zierde: Sie zieht eine waagerechte Kante über die Seite, an der das Auge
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
 * Fliesstext, egal ob er als HTML-Zeichenkette oder als React-Baum ankommt.
 *
 * Puck reicht ihn im Editor bereits als Baum durch, in der Datenbank liegt er
 * als Zeichenkette. Beides muss ankommen, sonst steht im Editor etwas anderes
 * als später auf der Seite.
 */
export function Fliesstext({ inhalt, klassen }: { inhalt: unknown; klassen: string }) {
  if (typeof inhalt !== "string") {
    return <div className={klassen}>{(inhalt as React.ReactNode) ?? null}</div>;
  }
  // Nur wo wirklich Bildplätze im Text stehen, wird die Bildertabelle
  // gebraucht – alle anderen Texte bleiben, wie sie waren.
  if (inhalt.includes("data-bild")) {
    return <FliesstextMitBildern html={DOMPurify.sanitize(inhalt)} klassen={klassen} />;
  }
  return <div className={klassen} dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(inhalt) }} />;
}

/**
 * Fliesstext mit Bildern darin – in Tabellen oder vom Text umflossen.
 *
 * Im Text steht statt einer Bildadresse ein Platz: `<img data-bild="…">`.
 * Hier wird er aufgelöst. Ist ein Bild hinterlegt, bekommt das <img> seine
 * Adresse; sonst tritt ein gestrichelter Platzhalter in derselben Grösse an
 * seine Stelle. So kann ein Bild mitten in einer Tabellenzelle stehen, ohne
 * dass der Text in Stücke zerlegt werden muss.
 */
export function FliesstextMitBildern({ html, klassen }: { html: string; klassen: string }) {
  const { data: bilder } = useSiteImages();
  const fertig = useMemo(() => bildplaetzeAufloesen(html, bilder ?? {}), [html, bilder]);
  // Noch einmal gereinigt: Die eingesetzten Adressen kommen aus der
  // Datenbank, und es soll keine Stelle geben, an der HTML ungeprüft landet.
  return <div className={klassen} dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(fertig) }} />;
}

// ── Überschrift allein ──────────────────────────────────────────────────────

/**
 * Die Schriftgrade der Überschriften.
 *
 * „Riesig" ist am 18. September dazugekommen. Bis dahin war die grösste Stufe
 * 36 px — kleiner als das, was eine gestaltete Seite für ihre Hauptüberschrift
 * nimmt; beim Nachbau einer fremden Seite stand unsere grösste Überschrift
 * neben ihrer mittleren. 72 px ist kein Ausreisser, sondern was ein
 * Seitenbaukasten dafür anbietet.
 *
 * Und: Gross wird nicht fett. Eine Auszeichnungsschrift wie Antic Didone lebt
 * vom Wechsel dünner und dicker Striche; `font-bold` walzt genau den platt.
 * Unter 36 px trägt das Fett noch, darüber schadet es.
 */
// `break-words hyphens-auto` an jeder Stufe: Ein langes deutsches Wort in einer
// grossen Ueberschrift passt auf einem Telefon in keine Spalte. Ohne Umbruch
// schiebt es die ganze Seite auf, und sie laesst sich seitlich schieben --
// gemessen auf "Still und Schwangerschaftskleidung": 509 px Bedarf in einer
// 326 px breiten Spalte. Die Vorlage setzt dort `overflow-wrap: break-word`.
// `hyphens-auto` trennt zusaetzlich nach deutschen Regeln; <html lang="de">
// steht in index.html, die Sprache ist also bekannt.
export const UMBRUCH = "break-words hyphens-auto";

export const SCHRIFTGRAD = {
  riesig: `text-4xl md:text-6xl lg:text-7xl font-medium leading-[1.15] ${UMBRUCH}`,
  gross: `text-3xl md:text-4xl font-bold ${UMBRUCH}`,
  mittel: `text-2xl font-bold ${UMBRUCH}`,
  klein: `text-xl font-bold ${UMBRUCH}`,
} as const;
