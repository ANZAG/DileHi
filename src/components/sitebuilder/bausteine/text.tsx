import DOMPurify from "dompurify";
import { Link } from "react-router-dom";
import { abstandKlasse, breitenKlasse, flaechenKlasse, type Breite, type Hintergrund } from "../gestaltung";
import { Fliesstext, type Gemeinsam, Oberzeile, Rahmen, SCHRIFTGRAD } from "./gemeinsam";

/** Text: Fließtext, Überschrift, Kennzahlen, Kästen und Knopf. */

// ── Fließtext ───────────────────────────────────────────────────────────────

/** Zusatzwuensche an den Fliesstext, alle abgeschaltet per Vorgabe. */
export type Fliesstextstil = {
  /**
   * Der Text steht auf einer farbigen Flaeche.
   *
   * `flaechenKlasse("akzent")` setzt `text-primary-foreground` am Kasten, aber
   * die `prose-*`-Farben hier sind spezifischer und gewinnen – der Text blieb
   * dunkel auf kraeftigem Grund. Mit dieser Angabe erben Absaetze und
   * Ueberschriften die Farbe der Flaeche.
   */
  aufFarbe?: boolean;
  /**
   * Die Ueberschriftengroessen der Vorlage statt der Vorgaben von `prose`.
   *
   * Gemessen an vuozvolc.de bei 1440 px: h2 48/57,6 in der Serifenschrift,
   * h3 22 und h4 14 gesperrt und in Grossbuchstaben, beide serifenlos.
   */
  vorlage?: boolean;
  /**
   * Die Schrift im Kasten der nachgebauten Vorlage.
   *
   * Dort ist der Kasten ein eigenes Blatt: 14 px Text bei 23,8 px Zeilenhöhe
   * in #666, Zwischentitel serifenlos (h2 26, h3 22 px), Absätze ohne
   * Aussenabstand und mit 1em Luft darunter, Tabellen mit feinen Linien in
   * #eee. Alles gemessen, nicht geschätzt.
   */
  karte?: boolean;
  /**
   * Nur mit `karte`: die grössere Schrift, mit der die Vorlage auf ihrer
   * Startseite setzt – Text 16/28,8 px (auf dem Telefon 14 px), die
   * Überschrift in der Serifenschrift mit 48 px.
   */
  gross?: boolean;
  /**
   * Der Lesetext der Vorlage ausserhalb der Karten, gemessen auf „Ernährung"
   * und „Naalbinding": „normal" 16 px bei 1,8 Zeilenhöhe (15 px bis 980, 14 px
   * bis 767 px Breite), „klein" 14 px bei 1,6 wie im sandfarbenen Kasten.
   * Zwischentitel in der Serifenschrift, fett, 25 px.
   */
  lesetext?: "normal" | "klein";
  /**
   * Zwischentitel auch auf schmalen Schirmen eingerückt, um `--einzug`. Die
   * Vorlage rückt sie dort um feste 232 Pixel ein; auf einem Telefon stehen
   * sie dadurch weit rechts.
   */
  titelEinzugSchmal?: boolean;
};

/**
 * Was im Fliesstext der Vorlage zwischen den Absätzen steht: umflossene
 * Bilder, Leerzeilen und Spalten. Für Karte und Lesetext gleich, damit ein
 * Bild in beiden an derselben Stelle sitzt.
 */
const EINGEBETTET =
  // Bilder, die der Text umfliesst: ein halbes Geviert darüber und
  // darunter, ein ganzes zum Text – wie bei WordPress, also in `em`. Bei
  // 14 px Text sind das 7 und 14 px, bei 16 px 8 und 16.
  "[&_.alignleft]:float-left [&_.alignleft]:mt-[.5em] [&_.alignleft]:mr-[1em] [&_.alignleft]:mb-[.5em] " +
  "[&_.alignright]:float-right [&_.alignright]:mt-[.5em] [&_.alignright]:ml-[1em] [&_.alignright]:mb-[.5em] " +
  // Wo die Vorlage eine leere Überschrift stehen hat, bleibt deren Platz
  // frei – ohne eine leere Überschrift in die Gliederung zu setzen.
  "[&_.leerzeile]:h-[30px] " +
  // Der Rahmen um ein umflossenes Bild hat selbst keine Höhe, aber 1em
  // Abstand – der Text darunter beginnt dadurch 14 px unter der Bildkante.
  "[&_.wp-block-image]:mb-[1em] " +
  "[&_.has-text-align-center]:text-center " +
  // Spalten im Text, etwa Logo neben Text oder ein Zitat neben seinem Bild.
  // Wie in der Vorlage erst ab 981 px nebeneinander, darunter gestapelt.
  // Der Abstand ist der der Vorlage (5,5 % der Zeile); wo sie anders setzt,
  // steht es als `style` am Element.
  "[&_.spalten]:grid [&_.spalten]:gap-y-[30px] min-[981px]:[&_.spalten]:grid-cols-2 " +
  "min-[981px]:[&_.spalten]:gap-x-[5.5%] [&_.spalten>*]:min-w-0 " +
  // Text neben einem Bild, das seine halbe Zeile ganz ausfüllt: so hoch wie
  // der Text daneben, auf dem Telefon 40 % der Breite hoch. Die beiden
  // Spalten teilen sich die ganze Zeile, auch wenn der Text darum herum
  // eingerückt ist – der negative Rand holt die Einrückung zurück. Der Text
  // steht dann wie in der Vorlage rechtsbündig mit 60,4 % der Spaltenbreite
  // und 30 px Innenabstand, beginnt also bei 39,6 % + 30 px; bei 1440 px sind
  // das dieselben 232 px wie der Einzug. Auf dem Telefon 30 px.
  "min-[981px]:[&_.spalten.bild-halb]:-ml-[var(--einzug,0px)] " +
  "min-[981px]:[&_.spalten.bild-halb>div:first-child]:pl-[calc(39.6%+30px)] " +
  "max-[980px]:[&_.spalten.bild-halb>div:first-child]:pl-[30px] " +
  "[&_.bildflaeche]:relative [&_.bildflaeche]:min-h-[40vw] min-[981px]:[&_.bildflaeche]:min-h-0 " +
  "[&_.bildflaeche_img]:absolute [&_.bildflaeche_img]:inset-0 [&_.bildflaeche_img]:h-full " +
  "[&_.bildflaeche_img]:w-full [&_.bildflaeche_img]:max-w-none [&_.bildflaeche_img]:object-cover " +
  // Ein freigestelltes Bild mit weichem Schatten, mittig in seiner Spalte.
  "[&_.mitte]:text-center [&_.schatten_img]:shadow-[6px_6px_18px_0_rgba(0,0,0,0.3)] " +
  "after:clear-both after:table after:content-['']";

/**
 * Wie Fliesstext in den Bausteinen aussieht.
 *
 * Als eigene Funktion, weil inzwischen mehrere Bausteine Fliesstext zeigen –
 * und ein Absatz im Textabschnitt und derselbe Absatz in einem Kasten dürfen
 * nicht verschieden aussehen.
 */
export function fliesstextKlassen(
  ausrichtung?: "links" | "mitte",
  aufzaehlung?: "punkte" | "schlicht",
  stil?: Fliesstextstil,
): string {
  // Auf farbigem Grund erbt alles die Schriftfarbe der Flaeche; sonst bleibt es
  // bei gedaempftem Fliesstext und kraeftigen Ueberschriften wie bisher.
  // `prose` faerbt ueber eigene Variablen und setzt am Wurzelelement selbst
  // eine Farbe. Einzelne `prose-p:text-current` greifen dort deshalb nicht --
  // die Variablen umzustellen ist der vorgesehene Weg und faerbt alles mit,
  // auch Aufzaehlungspunkte und Trennlinien.
  const farben = stil?.aufFarbe
    ? "[--tw-prose-body:currentColor] [--tw-prose-headings:currentColor] " +
      "[--tw-prose-bold:currentColor] [--tw-prose-links:currentColor] " +
      "[--tw-prose-counters:currentColor] [--tw-prose-bullets:currentColor] " +
      "[--tw-prose-hr:currentColor] [--tw-prose-quotes:currentColor] " +
      "prose-a:underline "
    : "prose-headings:text-foreground prose-p:text-muted-foreground " +
      "prose-li:text-muted-foreground prose-a:text-primary prose-strong:text-foreground " +
      "prose-em:text-foreground ";

  // Die Oberzeile im Fliesstext ist ein <h4> und traegt dieselbe Handschrift
  // wie die Oberzeile am Seitenkopf: klein, fett, gesperrt, Grossbuchstaben.
  const koepfe = stil?.vorlage
    ? "prose-h2:text-5xl prose-h2:leading-[1.2] prose-h2:font-normal prose-h2:mb-6 " +
      "prose-h3:font-sans prose-h3:text-[22px] prose-h3:font-medium prose-h3:leading-snug " +
      "prose-h4:font-sans prose-h4:text-sm prose-h4:font-bold prose-h4:uppercase " +
      "prose-h4:tracking-[0.08em] prose-h4:leading-[1.4] prose-h4:mb-2 " +
      // Die Linie neben der Oberzeile -- dieselbe Geste wie am Seitenkopf.
      // Die Vorlage setzt sie dort als eigenen Divi-Baustein; im Fliesstext
      // waere das ein Strich quer ueber den Text, also macht es die
      // Gestaltung des <h4> selbst.
      "prose-h4:flex prose-h4:items-center prose-h4:gap-4 " +
      "prose-h4:after:content-[''] prose-h4:after:h-px prose-h4:after:flex-1 " +
      "prose-h4:after:bg-current prose-h4:after:opacity-40 " +
      // Die waagerechten Linien, die den Kasteninhalt oben und unten
      // einklammern. Sie folgen der Schriftfarbe, damit sie auf hellem wie
      // auf farbigem Grund sitzen.
      "prose-hr:border-current prose-hr:opacity-30 prose-hr:my-8 "
    : "";

  if (stil?.lesetext) {
    // Wie die Karte, nur ohne Karte: Text #666, Überschriften dunkel, Links
    // blau und fett. Die Grössen sind die der Vorlage für Text, der frei auf
    // der Seite steht.
    const klein = stil.lesetext === "klein";
    return (
      "prose max-w-none " +
      // Wie `word-wrap: break-word` bei Divi: Ein Wort, das zwischen zwei
      // umflossenen Bildern keinen Platz hat, wird dort umbrochen, statt unter
      // die Bilder zu rutschen. So steht es auf „Naalbinding" in der Vorlage.
      "break-words " +
      "[--tw-prose-body:#666] [--tw-prose-bold:#666] [--tw-prose-headings:hsl(var(--foreground))] " +
      "[--tw-prose-bullets:#666] [--tw-prose-counters:#666] [--tw-prose-quotes:#666] " +
      "prose-a:text-[#2ea3f2] prose-a:font-bold prose-a:no-underline " +
      (klein
        ? "text-[14px] leading-[1.6] "
        : "text-[14px] leading-[1.8] md:text-[15px] min-[981px]:text-[16px] ") +
      "prose-p:my-0 prose-p:pb-[1em] [&_p:last-child]:pb-0 " +
      "prose-ul:my-0 prose-ul:pb-[1em] prose-li:my-0 [&_li>p]:my-0 [&_li>p]:pb-0 [&_li>p]:leading-[inherit] " +
      "prose-headings:mt-0 prose-headings:mb-0 " +
      // Zwischentitel: 25 px ab 981, 20 px darunter, 18 px auf dem Telefon.
      // Nach einem Absatz 23 px Luft – so weit stehen in der Vorlage zwei
      // Textbausteine auseinander; 1em davon bringt der Absatz schon mit.
      "prose-h3:font-serif prose-h3:font-bold prose-h3:text-[18px] md:prose-h3:text-[20px] " +
      "min-[981px]:prose-h3:text-[25px] prose-h3:leading-[1.4] prose-h3:pb-[10px] " +
      (klein ? "[&_p+h3]:mt-[9px] " : "[&_p+h3]:mt-[7px] ") +
      // Die Vorlage rückt die Zwischentitel mit festen Pixeln ein, auch auf
      // schmalen Schirmen. So weit wie möglich dasselbe – aber nie so weit,
      // dass für den Titel weniger als 9em bleiben; ein langes Wort ragte
      // sonst über den Rand.
      (stil.titelEinzugSchmal ? "max-[980px]:prose-h3:pl-[min(var(--einzug,0px),max(0px,calc(100%-9em)))] " : "") +
      // Im Kasten liegen zwischen Text und Zitatspalten die Nahtstellen dreier
      // Divi-Zeilen: 31 px davor, 20 px danach (gemessen bei 1440 px).
      (klein ? "[&_p+.spalten]:mt-[17px] [&_.spalten+p]:mt-[20px] " : "") +
      "prose-em:text-inherit prose-strong:font-bold " +
      "prose-figure:my-0 prose-img:m-0 prose-img:inline-block " +
      EINGEBETTET
    );
  }

  if (stil?.karte) {
    // Auf farbigem Grund folgen Text und Linien der Farbe der Fläche, sonst
    // die Werte der Vorlage: Text #666, Überschriften und Linien dunkel.
    const kartenFarben = stil.aufFarbe
      ? "[--tw-prose-body:currentColor] [--tw-prose-bold:currentColor] [--tw-prose-headings:currentColor] " +
        "[--tw-prose-bullets:currentColor] [--tw-prose-counters:currentColor] " +
        "[--linie:currentColor] prose-h4:text-current prose-a:text-[#2ea3f2] "
      : "[--tw-prose-body:#666] [--tw-prose-bold:#666] [--tw-prose-headings:hsl(var(--foreground))] " +
        "[--tw-prose-bullets:#666] [--tw-prose-counters:#666] [--linie:#000] " +
        "prose-a:text-[#2ea3f2] prose-h4:text-primary ";
    // Die grosse Fassung steht nur auf der Startseite der Vorlage: Text wie
    // der Lesetext, die Überschrift in der Serifenschrift – 20 px auf dem
    // Telefon, 48 px ab 981 px, mit 30 bzw. 22 px Luft zum Text.
    const schrift = stil.gross
      ? "text-[14px] md:text-[15px] min-[981px]:text-[16px] prose-p:leading-[1.8] " +
        "prose-h2:font-serif prose-h2:text-[20px] md:prose-h2:text-[32px] min-[981px]:prose-h2:text-[48px] " +
        "prose-h2:leading-[1.2] prose-h2:pb-[10px] [&_h2+*]:mt-[30px] min-[981px]:[&_h2+*]:mt-[22px] " +
        // Divi nimmt dem letzten Absatz eines Textbausteins den Abstand nach
        // unten, auch wenn danach noch eine Überschrift steht (`p:last-of-type`).
        // Die Karte ist dort ein einziger Baustein.
        "[&_p:last-of-type]:pb-0 "
      : "prose-p:leading-[1.7] prose-h2:text-[26px] prose-h2:leading-none prose-h2:pb-[10px] ";
    return (
      "prose prose-sm max-w-none " + kartenFarben + schrift +
      "prose-a:font-bold prose-a:no-underline " +
      "prose-p:my-0 prose-p:pb-[1em] " +
      // Listen wie gemessen: 14 px Einzug, Punkte aussen, 26 px Zeilenhöhe.
      "prose-li:my-0 prose-li:pl-0 prose-li:leading-[26px] prose-ul:my-0 prose-ul:pl-[14px] prose-ul:pb-[1em] " +
      // Der Editor legt in jeden Listenpunkt einen Absatz; der darf dort
      // keinen eigenen Abstand mitbringen.
      "[&_li>p]:my-0 [&_li>p]:pb-0 [&_li>p]:leading-[inherit] " +
      "prose-headings:font-sans prose-headings:font-normal prose-headings:mt-0 prose-headings:mb-0 " +
      "prose-h3:text-[22px] prose-h3:leading-none prose-h3:pb-[10px] " +
      // Das Schlagwort im Kasten sitzt auf der Linie – dieselbe Geste wie im
      // Seitenkopf: Wort, 32 px Luft, Linie bis zum Rand.
      "prose-h4:text-sm prose-h4:font-bold prose-h4:uppercase prose-h4:tracking-[1px] prose-h4:leading-[1.4] " +
      // Darunter 30 px, ab 981 px 23 – wie am Seitenkopf.
      "prose-h4:flex prose-h4:items-center prose-h4:gap-8 prose-h4:min-h-[23px] prose-h4:mb-[30px] min-[981px]:prose-h4:mb-[23px] " +
      "prose-h4:after:content-[''] prose-h4:after:h-px prose-h4:after:flex-1 prose-h4:after:bg-[var(--linie)] " +
      // Die Linien oben und unten im Kasten: 1 px, mit je 11 px Luft – so
      // liegen sie 72 px innerhalb des Rahmens wie in der Vorlage.
      "prose-hr:border-[var(--linie)] prose-hr:my-[11px] " +
      // Nach einer Linie 36 px Luft (die 11 px der Linie fallen mit ihnen
      // zusammen, es bleiben 25 px mehr), und der letzte Absatz vor einer
      // Linie oder am Ende ohne Abstand darunter. Gemessen: So stehen alle
      // Zwischentitel und die untere Linie auf den Pixel wie in der Vorlage.
      "[&_hr+*]:mt-[36px] [&_p:has(+hr)]:pb-0 [&_ul:has(+hr)]:pb-0 [&_p:last-child]:pb-0 " +
      // Eine Abbildung mit Tabelle: Die Tabelle hat unten 14 px Luft, die
      // Abbildung darum noch einmal 14 px. Mit nur einem davon rückte der
      // Text nach jeder Tabelle 15 px höher – nach fünf Tabellen 115 px.
      // `overflow-x-auto` wie bei WordPress-Tabellen: Die Abbildung wird damit
      // eine eigene Fläche, und die beiden Abstände fallen nicht zu einem
      // zusammen. Nebenbei lässt sich eine zu breite Tabelle auf dem Telefon
      // seitlich schieben, statt die Seite aufzudrücken.
      "prose-figure:my-0 prose-figure:mb-[14px] prose-figure:overflow-x-auto prose-img:m-0 prose-img:inline-block " +
      "prose-table:mt-0 prose-table:mb-[14px] prose-table:w-full prose-table:border-collapse " +
      "prose-thead:border-0 prose-tr:border-0 " +
      // Tabellen wie gemessen: aussen #eee, die Zellen rechts, unten und
      // links #666, oben #eee – zusammengefallen ergibt das das sichtbare
      // Raster der Vorlage.
      // `prose` setzt Tabellen eine Stufe kleiner (12/18 px); die Vorlage
      // bleibt dort bei 14/23,8 px wie im übrigen Text.
      "prose-table:border prose-table:border-[#eee] prose-table:text-[14px] prose-td:leading-[1.7] " +
      "prose-td:border prose-td:border-[#666] prose-td:border-t-[#eee] prose-td:px-6 prose-td:py-1.5 prose-td:align-middle " +
      EINGEBETTET
    );
  }

  return (
    // Fliesstext war im Original gedämpft (grau), Überschriften nicht. Ohne das
    // wirkte die neue Seite dunkler als die alte.
    //
    // `sm:prose` war wirkungslos: `prose` ist die Grundklasse, kein Groessen-
    // schalter, der sich vor `prose-sm` schiebt. Der Fliesstext blieb deshalb
    // auch auf dem Schirm bei 14 px statt der gemeinten 16. `sm:prose-base`
    // ist der Schalter, der das tut.
    "prose prose-sm sm:prose-base dark:prose-invert max-w-none " +
    "prose-headings:font-serif " + farben + koepfe +
    // Kursives war im Original nicht grau, sondern in Textfarbe und leicht
    // fetter – der Schlusssatz auf „Über uns" ist genau so gesetzt. Ohne das
    // ging die Hervorhebung im Fliesstext unter. Die Farbe steckt oben in
    // `farben`, hier bleibt nur das Gewicht.
    "prose-em:font-medium " +
    // Aufzählungen standen im Original mit den Punkten INNERHALB des Textes
    // (`list-inside`) und enger beieinander; `prose` haengt sie stattdessen
    // links aus und setzt sie weiter auseinander.
    (aufzaehlung === "schlicht"
      ? "prose-ul:list-none prose-ul:pl-0 prose-ul:space-y-3 prose-li:my-0 prose-li:pl-0"
      : "prose-ul:list-inside prose-ul:pl-2 prose-ul:space-y-1 prose-li:my-0 prose-li:pl-0") +
    // Zentriert nur den Text, nicht die Aufzählungspunkte – die sähen sonst
    // aus, als wären sie verrutscht.
    (ausrichtung === "mitte" ? " text-center prose-headings:text-center" : "")
  );
}

export function Textabschnitt({
  inhalt, ausrichtung, aufzaehlung, ...rest
}: Gemeinsam & {
  inhalt: unknown;
  ausrichtung?: "links" | "mitte";
  /** „punkte" = Aufzählungszeichen, „schlicht" = Liste ohne Punkte. Beides
   *  kommt im Original vor: die Vorführungen auf „Über uns" mit Punkten, die
   *  Epochenliste auf „Für Veranstalter" ohne. */
  aufzaehlung?: "punkte" | "schlicht";
}) {
  const klassen = fliesstextKlassen(ausrichtung, aufzaehlung);

  // Puck reicht den Text entweder als HTML-Zeichenkette durch (so liegt er in
  // der Datenbank) oder im Editor bereits als React-Baum. Beides muss hier
  // ankommen, sonst steht im Editor etwas anderes als später auf der Seite.
  if (typeof inhalt !== "string") {
    return (
      <Rahmen {...rest}>
        <div className={klassen}>{(inhalt as React.ReactNode) ?? null}</div>
      </Rahmen>
    );
  }

  return (
    <Rahmen {...rest}>
      <div
        className={klassen}
        // Geschrieben wird das nur von Leuten mit Bearbeitungsrecht – anders
        // als Forenbeiträge, die jedes Mitglied verfassen kann. Gesäubert wird
        // trotzdem: Ein übernommenes Konto soll nicht auf jeder öffentlichen
        // Seite Code ausführen können.
        dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(inhalt) }}
      />
    </Rahmen>
  );
}

export type Schriftgrad = keyof typeof SCHRIFTGRAD;

export function Ueberschrift({
  oberzeile, oberzeileStrich, text, groesse, ausrichtung, stil, ...rest
}: Gemeinsam & {
  oberzeile?: string; text: string;
  groesse: Schriftgrad; ausrichtung: "links" | "mitte";
  /** Linie neben dem Schlagwort, wie auf vielen Vorlagen-Seiten. */
  oberzeileStrich?: boolean;
  /**
   * „vorlage": das Schlagwort allein in der Form der nachgebauten Vorlage –
   * schwarze Linien, eine 700 px breite Zeile, Abstände wie dort gemessen.
   */
  stil?: "standard" | "vorlage";
}) {
  const Tag = groesse === "riesig" || groesse === "gross" ? "h1" : groesse === "klein" ? "h3" : "h2";

  // Das Schlagwort zwischen zwei Linien, wie über den Portraits der Vorlage:
  // eine Zeile von 80 % der Breite, höchstens 700 px, 27 px Luft darüber
  // (30 auf schmalen Schirmen), darunter so viel, dass der folgende Baustein
  // mit seinem eigenen Abstand dort beginnt, wo er in der Vorlage steht.
  if (stil === "vorlage" && !text?.trim()) {
    const grund = rest.hintergrund && rest.hintergrund !== "keine" ? rest.hintergrund : "karte";
    return (
      <section className={`${flaechenKlasse(grund)} pt-[30px] pb-[14px] min-[981px]:pt-[27px] min-[981px]:pb-[19px]`}>
        <div className="mx-auto w-[80%] max-w-[700px]">
          <Oberzeile text={oberzeile} mitte={ausrichtung === "mitte"} strich={oberzeileStrich} vorlage unten="mb-0" />
        </div>
      </section>
    );
  }

  // Ein Schlagwort ohne Überschrift darunter.
  //
  // Vorlagen setzen so eine Marke mitten auf die Seite: ein kurzes Wort in
  // Kapitälchen zwischen zwei Linien, sonst nichts. Ohne diesen Fall stünde
  // darunter eine leere Überschrift – unsichtbar, aber mit ihrem Abstand.
  if (!text?.trim()) {
    return (
      <Rahmen {...rest}>
        <Oberzeile text={oberzeile} mitte={ausrichtung === "mitte"} strich={oberzeileStrich} />
      </Rahmen>
    );
  }

  return (
    <Rahmen {...rest}>
      <Oberzeile text={oberzeile} mitte={ausrichtung === "mitte"} strich={oberzeileStrich} />
      <Tag
        className={`font-serif ${SCHRIFTGRAD[groesse] ?? SCHRIFTGRAD.mittel} ${
          ausrichtung === "mitte" ? "text-center" : ""
        }`}
      >
        {text}
      </Tag>
    </Rahmen>
  );
}

// ── Kennzahlen ──────────────────────────────────────────────────────────────

export function Kennzahlen({
  eintraege, hintergrund, ...rest
}: Gemeinsam & { eintraege: { titel: string; wert: string }[] }) {
  const liste = eintraege ?? [];
  if (liste.length === 0) return null;

  // Feste Klassen statt errechneter: Tailwind erzeugt nur, was im Quelltext
  // steht – ein zusammengesetzter Klassenname wie `sm:grid-cols-${n}` landet
  // gar nicht erst im Stylesheet.
  const raster =
    liste.length >= 4 ? "sm:grid-cols-4"
    : liste.length === 3 ? "sm:grid-cols-3"
    : liste.length === 2 ? "sm:grid-cols-2"
    : "";

  return (
    <Rahmen {...rest} hintergrund={hintergrund ?? "karte"}>
      <div className={`grid grid-cols-1 ${raster} gap-4 text-sm`}>
        {liste.map((e, i) => (
          <div key={i}>
            <span className="font-semibold">{e.titel}</span>
            <p className="text-muted-foreground">{e.wert}</p>
          </div>
        ))}
      </div>
    </Rahmen>
  );
}

// ── Text mit Einzug ─────────────────────────────────────────────────────────

/**
 * Lesetext, der links eingerückt beginnt – frei oder in einem Kasten.
 *
 * Auf „Ernährung" läuft der Text der Vorlage nach dem Seitenanfang nicht an
 * der Kante der Zeile, sondern gut 230 px weiter rechts; der sandfarbene
 * Kasten beginnt 30 px davor. Die Vorlage setzt das mit festen Pixelwerten,
 * deshalb auch hier eine Zahl. Unter 981 px gibt es keinen Einzug.
 *
 * Die Luft oben und unten ist ebenfalls eine Zahl, getrennt für breite und
 * schmale Schirme: Die Vorlage schiebt ihre Abschnitte mit festen Werten
 * übereinander, und die lassen sich nicht aus einer Stufe ablesen.
 */
export function TextMitEinzug({
  inhalt, einzug, grund, kasten, schrift, titelEinzugSchmal,
  luftOben, luftUnten, luftObenSchmal, luftUntenSchmal, breite,
}: {
  inhalt: unknown;
  /** Einzug in Pixeln ab 981 px Breite. */
  einzug?: number;
  /** Grund des Abschnitts über die ganze Breite. */
  grund?: Hintergrund;
  /** Grund des Kastens um den Text; „keine" für Text ohne Kasten. */
  kasten?: Hintergrund;
  schrift?: "normal" | "klein";
  titelEinzugSchmal?: boolean;
  luftOben?: number;
  luftUnten?: number;
  luftObenSchmal?: number;
  luftUntenSchmal?: number;
  breite?: Breite;
}) {
  const px = (wert: number | undefined, vorgabe: number) => `${Math.max(0, Number(wert ?? vorgabe))}px`;
  const mitKasten = Boolean(kasten && kasten !== "keine");
  const stil = {
    "--einzug": px(einzug, 0),
    "--luft-oben": px(luftOben, 27),
    "--luft-unten": px(luftUnten, 27),
    "--luft-oben-schmal": px(luftObenSchmal, 30),
    "--luft-unten-schmal": px(luftUntenSchmal, 30),
  } as React.CSSProperties;
  const text = (
    <Fliesstext
      inhalt={inhalt}
      klassen={fliesstextKlassen(undefined, undefined, {
        lesetext: schrift === "klein" ? "klein" : "normal",
        titelEinzugSchmal,
      })}
    />
  );

  return (
    <section
      style={stil}
      className={`${flaechenKlasse(grund ?? "karte")} pt-[var(--luft-oben-schmal)] pb-[var(--luft-unten-schmal)] min-[981px]:pt-[var(--luft-oben)] min-[981px]:pb-[var(--luft-unten)]`}
    >
      <div className={breitenKlasse(breite ?? "sehr_breit")}>
        {mitKasten ? (
          // Innen 30 px, auf dem Telefon 20 – und unten ab 981 px nur 19, so
          // endet der Kasten der Vorlage. Er beginnt 27 px vor dem Einzug:
          // Die Vorlage rückt ihn um 205 px ein, den Text daneben um 232.
          <div
            className={`${flaechenKlasse(kasten)} p-5 md:p-[30px] min-[981px]:pb-[19px] min-[981px]:ml-[max(0px,calc(var(--einzug)-27px))]`}
          >
            {text}
          </div>
        ) : (
          <div className="min-[981px]:pl-[var(--einzug)]">{text}</div>
        )}
      </div>
    </section>
  );
}

// ── Kasten mit Rahmen ───────────────────────────────────────────────────────

/**
 * Ein abgesetzter Kasten um einen längeren Textteil.
 *
 * Unterscheidet sich vom Hintergrund an einem gewöhnlichen Textabschnitt in
 * zwei Punkten, die zusammen das Aussehen ausmachen: keine runden Ecken, und
 * die Möglichkeit einer zweiten dünnen Linie innerhalb der Fläche. Vorlagen
 * setzen damit ganze Kapitel ab – bei uns sah dieselbe Stelle bisher aus wie
 * ein Hinweiskasten.
 */
export function Rahmenkasten({
  inhalt, grund, rahmen, ausrichtung, breite, abstandOben, abstandUnten, abstand, flaeche,
}: Pick<Gemeinsam, "breite" | "abstandOben" | "abstandUnten" | "abstand" | "flaeche"> & {
  inhalt: unknown;
  grund?: Hintergrund;
  rahmen?: boolean;
  ausrichtung?: "links" | "mitte";
}) {
  const inneres = (
    <div className={`${flaechenKlasse(grund)} p-6 md:p-10`}>
      {rahmen ? (
        <div className="border border-foreground/20 p-5 md:p-8">
          <Fliesstext inhalt={inhalt} klassen={fliesstextKlassen(ausrichtung, undefined, { aufFarbe: grund === "akzent", vorlage: true })} />
        </div>
      ) : (
        <Fliesstext inhalt={inhalt} klassen={fliesstextKlassen(ausrichtung, undefined, { aufFarbe: grund === "akzent", vorlage: true })} />
      )}
    </div>
  );

  if (flaeche === "voll") {
    return (
      <section className={abstandKlasse(abstandOben, abstandUnten, abstand)}>{inneres}</section>
    );
  }
  return (
    <section className={`${breitenKlasse(breite)} ${abstandKlasse(abstandOben, abstandUnten, abstand)}`}>
      {inneres}
    </section>
  );
}

// ── Knopf ───────────────────────────────────────────────────────────────────

export function Knopf({
  beschriftung, ziel, art, ausrichtung, breite, abstandOben, abstandUnten, abstand,
}: Gemeinsam & {
  beschriftung: string;
  ziel: string;
  art: "gefuellt" | "umrandet" | "schlicht" | "verweis";
  ausrichtung: "links" | "mitte" | "rechts";
}) {
  const arten = {
    gefuellt: "bg-primary text-primary-foreground hover:opacity-90",
    umrandet: "border border-primary text-primary hover:bg-primary/10",
    schlicht: "text-primary hover:underline",
    verweis: "text-primary hover:underline",
  };
  const lage = { links: "justify-start", mitte: "justify-center", rechts: "justify-end" };
  // „Verweis" ist ein Link im Fliesstext, kein Knopf: keine Polsterung, keine
  // kleinere Schrift. Genau so steht „Zur Kontaktseite →" im Original – als
  // Knopf gesetzt sah es aus wie eine zweite Schaltflaeche.
  const klasse =
    art === "verweis"
      ? "inline-flex items-center font-medium transition-colors text-primary hover:underline"
      : `inline-flex items-center rounded-md px-4 py-2 text-sm font-medium transition-colors ${
          arten[art] ?? arten.gefuellt
        }`;

  return (
    <div className={`${breitenKlasse(breite)} ${abstandKlasse(abstandOben, abstandUnten, abstand ?? "klein")}`}>
      <div className={`flex ${lage[ausrichtung] ?? lage.links}`}>
        {ziel?.startsWith("http") ? (
          <a href={ziel} target="_blank" rel="noreferrer" className={klasse}>{beschriftung}</a>
        ) : (
          <Link to={ziel || "/"} className={klasse}>{beschriftung}</Link>
        )}
      </div>
    </div>
  );
}
