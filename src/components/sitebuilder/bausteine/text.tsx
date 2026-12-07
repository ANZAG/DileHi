import DOMPurify from "dompurify";
import { Link } from "react-router-dom";
import { abstandKlasse, breitenKlasse, flaechenKlasse, type Breite, type Hintergrund } from "../gestaltung";
import { Fliesstext, type Gemeinsam, Oberzeile, Rahmen, SCHRIFTGRAD } from "./gemeinsam";
import { istFremdeAdresse, sicheresZiel } from "@/lib/linkziel";

/* Text: Fließtext, Überschrift, Kennzahlen, Kästen und Knopf. */

/** Zusatzwuensche an den Fliesstext, alle abgeschaltet per Vorgabe. */
export type Fliesstextstil = {
  /**
   * Der Text steht auf einer farbigen Flaeche und erbt deren Farbe.
   *
   * Noetig, weil die `prose-*`-Farben spezifischer sind als
   * `text-primary-foreground` an der Flaeche.
   */
  aufFarbe?: boolean;
  /** Die Ueberschriftengroessen der nachgebauten Vorlage statt der Vorgaben von `prose`. */
  vorlage?: boolean;
  /** Die Schrift im Kasten der nachgebauten Vorlage, samt Tabellen und Listen. */
  karte?: boolean;
  /** Nur mit `karte`: die grössere Schrift der Startseite der Vorlage. */
  gross?: boolean;
  /** Der Lesetext der Vorlage ausserhalb der Karten; „klein“ wie in ihren Kästen. */
  lesetext?: "normal" | "klein";
  /** Zwischentitel auch auf schmalen Schirmen um `--einzug` eingerückt, wie in der Vorlage. */
  titelEinzugSchmal?: boolean;
};

/**
 * Was im Fliesstext der Vorlage zwischen den Absätzen steht: umflossene
 * Bilder, Leerzeilen und Spalten. Für Karte und Lesetext gleich, damit ein
 * Bild in beiden an derselben Stelle sitzt.
 */
const EINGEBETTET =
  // Abstände in `em` wie bei WordPress, damit sie mit der Schrift wachsen.
  "[&_.alignleft]:float-left [&_.alignleft]:mt-[.5em] [&_.alignleft]:mr-[1em] [&_.alignleft]:mb-[.5em] " +
  "[&_.alignright]:float-right [&_.alignright]:mt-[.5em] [&_.alignright]:ml-[1em] [&_.alignright]:mb-[.5em] " +
  // Wo die Vorlage eine leere Überschrift stehen hat, bleibt deren Platz
  // frei – ohne eine leere Überschrift in die Gliederung zu setzen.
  "[&_.leerzeile]:h-[30px] " +
  // Der Rahmen um ein umflossenes Bild hat selbst keine Höhe, nur Abstand.
  "[&_.wp-block-image]:mb-[1em] " +
  "[&_.has-text-align-center]:text-center " +
  // Spalten im Text erst ab 981 px nebeneinander; abweichende Abstände stehen
  // als `style` am Element.
  "[&_.spalten]:grid [&_.spalten]:gap-y-[30px] min-[981px]:[&_.spalten]:grid-cols-2 " +
  "min-[981px]:[&_.spalten]:gap-x-[5.5%] [&_.spalten>*]:min-w-0 " +
  // Text neben einem Bild, das seine halbe Zeile ganz ausfüllt. Die Spalten
  // teilen sich die ganze Zeile, auch wenn der Text darum herum eingerückt
  // ist – der negative Rand holt die Einrückung zurück.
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
 * Die Klassen für Fliesstext in den Bausteinen – an einer Stelle, damit ein
 * Absatz im Textabschnitt und in einem Kasten gleich aussieht.
 */
export function fliesstextKlassen(
  ausrichtung?: "links" | "mitte",
  aufzaehlung?: "punkte" | "schlicht",
  stil?: Fliesstextstil,
): string {
  // `prose` faerbt ueber eigene Variablen und setzt am Wurzelelement selbst
  // eine Farbe; einzelne `prose-p:text-current` greifen deshalb nicht. Die
  // Variablen umzustellen faerbt alles mit, auch Aufzaehlungspunkte und Linien.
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
      // Die Linie neben der Oberzeile zeichnet das <h4> selbst; ein eigenes
      // Element waere im Fliesstext ein Strich quer ueber den Text.
      "prose-h4:flex prose-h4:items-center prose-h4:gap-4 " +
      "prose-h4:after:content-[''] prose-h4:after:h-px prose-h4:after:flex-1 " +
      "prose-h4:after:bg-current prose-h4:after:opacity-40 " +
      // Die Linien folgen der Schriftfarbe, damit sie auf hellem wie auf
      // farbigem Grund sitzen.
      "prose-hr:border-current prose-hr:opacity-30 prose-hr:my-8 "
    : "";

  if (stil?.lesetext) {
    // Farben wie in der Karte, Grössen wie beim freien Text der Vorlage.
    const klein = stil.lesetext === "klein";
    return (
      "prose max-w-none " +
      // Ein Wort, das zwischen zwei umflossenen Bildern keinen Platz hat, wird
      // umbrochen, statt unter die Bilder zu rutschen.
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
      // Nach einem Absatz bringt der Absatz 1em der Luft schon mit.
      "prose-h3:font-serif prose-h3:font-bold prose-h3:text-[18px] md:prose-h3:text-[20px] " +
      "min-[981px]:prose-h3:text-[25px] prose-h3:leading-[1.4] prose-h3:pb-[10px] " +
      (klein ? "[&_p+h3]:mt-[9px] " : "[&_p+h3]:mt-[7px] ") +
      // Nie so weit eingerückt, dass für den Titel weniger als 9em bleiben;
      // ein langes Wort ragte sonst über den Rand.
      (stil.titelEinzugSchmal ? "max-[980px]:prose-h3:pl-[min(var(--einzug,0px),max(0px,calc(100%-9em)))] " : "") +
      // Abstände um Zitatspalten im Kasten wie in der Vorlage.
      (klein ? "[&_p+.spalten]:mt-[17px] [&_.spalten+p]:mt-[20px] " : "") +
      "prose-em:text-inherit prose-strong:font-bold " +
      "prose-figure:my-0 prose-img:m-0 prose-img:inline-block " +
      EINGEBETTET
    );
  }

  if (stil?.karte) {
    // Auf farbigem Grund folgen Text und Linien der Farbe der Fläche, sonst
    // den Farben der Vorlage.
    const kartenFarben = stil.aufFarbe
      ? "[--tw-prose-body:currentColor] [--tw-prose-bold:currentColor] [--tw-prose-headings:currentColor] " +
        "[--tw-prose-bullets:currentColor] [--tw-prose-counters:currentColor] " +
        "[--linie:currentColor] prose-h4:text-current prose-a:text-[#2ea3f2] "
      : "[--tw-prose-body:#666] [--tw-prose-bold:#666] [--tw-prose-headings:hsl(var(--foreground))] " +
        "[--tw-prose-bullets:#666] [--tw-prose-counters:#666] [--linie:#000] " +
        "prose-a:text-[#2ea3f2] prose-h4:text-primary ";
    const schrift = stil.gross
      ? "text-[14px] md:text-[15px] min-[981px]:text-[16px] prose-p:leading-[1.8] " +
        "prose-h2:font-serif prose-h2:text-[20px] md:prose-h2:text-[32px] min-[981px]:prose-h2:text-[48px] " +
        "prose-h2:leading-[1.2] prose-h2:pb-[10px] [&_h2+*]:mt-[30px] min-[981px]:[&_h2+*]:mt-[22px] " +
        // Wie in der Vorlage verliert der letzte Absatz seinen Abstand nach
        // unten, auch wenn danach noch eine Überschrift steht.
        "[&_p:last-of-type]:pb-0 "
      : "prose-p:leading-[1.7] prose-h2:text-[26px] prose-h2:leading-none prose-h2:pb-[10px] ";
    return (
      "prose prose-sm max-w-none " + kartenFarben + schrift +
      "prose-a:font-bold prose-a:no-underline " +
      "prose-p:my-0 prose-p:pb-[1em] " +
      "prose-li:my-0 prose-li:pl-0 prose-li:leading-[26px] prose-ul:my-0 prose-ul:pl-[14px] prose-ul:pb-[1em] " +
      // Der Editor legt in jeden Listenpunkt einen Absatz; der darf dort
      // keinen eigenen Abstand mitbringen.
      "[&_li>p]:my-0 [&_li>p]:pb-0 [&_li>p]:leading-[inherit] " +
      "prose-headings:font-sans prose-headings:font-normal prose-headings:mt-0 prose-headings:mb-0 " +
      "prose-h3:text-[22px] prose-h3:leading-none prose-h3:pb-[10px] " +
      // Das Schlagwort im Kasten sitzt auf der Linie wie im Seitenkopf.
      "prose-h4:text-sm prose-h4:font-bold prose-h4:uppercase prose-h4:tracking-[1px] prose-h4:leading-[1.4] " +
      "prose-h4:flex prose-h4:items-center prose-h4:gap-8 prose-h4:min-h-[23px] prose-h4:mb-[30px] min-[981px]:prose-h4:mb-[23px] " +
      "prose-h4:after:content-[''] prose-h4:after:h-px prose-h4:after:flex-1 prose-h4:after:bg-[var(--linie)] " +
      "prose-hr:border-[var(--linie)] prose-hr:my-[11px] " +
      // Der letzte Absatz vor einer Linie oder am Ende ohne Abstand darunter.
      "[&_hr+*]:mt-[36px] [&_p:has(+hr)]:pb-0 [&_ul:has(+hr)]:pb-0 [&_p:last-child]:pb-0 " +
      // Tabelle und Abbildung haben je eigenen Abstand nach unten. Erst
      // `overflow-x-auto` macht die Abbildung zu einer eigenen Fläche, sodass
      // die beiden Abstände nicht zusammenfallen; nebenbei lässt sich eine zu
      // breite Tabelle auf dem Telefon seitlich schieben.
      "prose-figure:my-0 prose-figure:mb-[14px] prose-figure:overflow-x-auto prose-img:m-0 prose-img:inline-block " +
      "prose-table:mt-0 prose-table:mb-[14px] prose-table:w-full prose-table:border-collapse " +
      "prose-thead:border-0 prose-tr:border-0 " +
      // Die Zellränder ergeben zusammengefallen das Raster der Vorlage.
      // `prose` setzt Tabellen eine Stufe kleiner; die Vorlage nicht.
      "prose-table:border prose-table:border-[#eee] prose-table:text-[14px] prose-td:leading-[1.7] " +
      "prose-td:border prose-td:border-[#666] prose-td:border-t-[#eee] prose-td:px-6 prose-td:py-1.5 prose-td:align-middle " +
      EINGEBETTET
    );
  }

  return (
    // `sm:prose-base`, nicht `sm:prose`: `prose` ist die Grundklasse und
    // schiebt sich nicht vor `prose-sm`.
    "prose prose-sm sm:prose-base dark:prose-invert max-w-none " +
    "prose-headings:font-serif " + farben + koepfe +
    // Kursives leicht fetter, sonst geht die Hervorhebung im gedämpften
    // Fliesstext unter; die Farbe steckt in `farben`.
    "prose-em:font-medium " +
    // Punkte innerhalb des Textes und enger gesetzt; `prose` haengt sie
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
  /** „punkte“ = Aufzählungszeichen, „schlicht“ = Liste ohne Punkte. */
  aufzaehlung?: "punkte" | "schlicht";
}) {
  const klassen = fliesstextKlassen(ausrichtung, aufzaehlung);

  // Im Editor reicht Puck den Text als React-Baum durch, aus der Datenbank
  // kommt er als HTML-Zeichenkette.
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
        // Gesäubert, obwohl nur Leute mit Bearbeitungsrecht schreiben: Ein
        // übernommenes Konto soll nicht auf jeder öffentlichen Seite Code
        // ausführen können.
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
  /** „vorlage“: das Schlagwort allein in der Form der nachgebauten Vorlage. */
  stil?: "standard" | "vorlage";
}) {
  const Tag = groesse === "riesig" || groesse === "gross" ? "h1" : groesse === "klein" ? "h3" : "h2";

  // Unten nur so viel Luft, dass der folgende Baustein mit seinem eigenen
  // Abstand dort beginnt, wo er in der Vorlage steht.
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

  // Ein Schlagwort ohne Überschrift; sonst stünde darunter eine leere
  // Überschrift – unsichtbar, aber mit ihrem Abstand.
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

export function Kennzahlen({
  eintraege, hintergrund, ...rest
}: Gemeinsam & { eintraege: { titel: string; wert: string }[] }) {
  const liste = eintraege ?? [];
  if (liste.length === 0) return null;

  // Feste Klassen statt errechneter: Tailwind erzeugt nur, was wörtlich im
  // Quelltext steht.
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

/**
 * Lesetext, der links eingerückt beginnt – frei oder in einem Kasten.
 *
 * Einzug und Luft sind Pixelzahlen statt Stufen, weil die nachgebaute Vorlage
 * mit festen Werten arbeitet. Unter 981 px gibt es keinen Einzug.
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
  /** Grund des Kastens um den Text; „keine“ für Text ohne Kasten. */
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
          // Der Kasten beginnt wie in der Vorlage 27 px vor dem Einzug des Textes.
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

/**
 * Ein abgesetzter Kasten um einen längeren Textteil, etwa ein ganzes Kapitel.
 *
 * Anders als der Hintergrund eines Textabschnitts ohne runde Ecken und
 * wahlweise mit einer zweiten dünnen Linie innerhalb der Fläche.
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
  const sicher = sicheresZiel(ziel);
  // „Verweis“ ist ein Link im Fliesstext, kein Knopf: keine Polsterung, keine
  // kleinere Schrift.
  const klasse =
    art === "verweis"
      ? "inline-flex items-center font-medium transition-colors text-primary hover:underline"
      : `inline-flex items-center rounded-md px-4 py-2 text-sm font-medium transition-colors ${
          arten[art] ?? arten.gefuellt
        }`;

  return (
    <div className={`${breitenKlasse(breite)} ${abstandKlasse(abstandOben, abstandUnten, abstand ?? "klein")}`}>
      <div className={`flex ${lage[ausrichtung] ?? lage.links}`}>
        {sicher && istFremdeAdresse(sicher) ? (
          <a href={sicher} target="_blank" rel="noreferrer" className={klasse}>{beschriftung}</a>
        ) : (
          <Link to={sicher ?? "/"} className={klasse}>{beschriftung}</Link>
        )}
      </div>
    </div>
  );
}
