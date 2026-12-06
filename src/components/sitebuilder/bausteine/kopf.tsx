import DOMPurify from "dompurify";
import { useSiteImage } from "@/hooks/useSiteImage";
import { SpeicherBild } from "@/components/SpeicherBild";
import { EINBLENDEN } from "@/lib/einblenden";
import {
  FARBGRUND, abstandKlasse, breitenKlasse, flaechenKlasse, grundKlasse, polsterung, textKlasse,
  type Breite, type Hintergrund, type Textfarbe,
} from "../gestaltung";
import { type Gemeinsam, Oberzeile, SCHRIFTGRAD, UMBRUCH } from "./gemeinsam";
import { Schriftgrad } from "./text";

/** Der Kopf einer Seite: Titelbild und Seitenkopf ohne Bild. */

// ── Titelbild ───────────────────────────────────────────────────────────────

export function Titelbild({
  bildSchluessel, ueberschrift, unterzeile, hoehe, farbeUeberschrift, farbeUnterzeile,
}: {
  bildSchluessel: string;
  ueberschrift: string;
  unterzeile?: string;
  hoehe: "klein" | "mittel" | "gross";
  farbeUeberschrift?: Textfarbe;
  farbeUnterzeile?: Textfarbe;
}) {
  const bild = useSiteImage(bildSchluessel ?? "");
  // Ohne hinterlegtes Bild der Farbverlauf statt eines leeren <img>.
  const hatBild = Boolean(bildSchluessel && bild.src);
  const hoehen = {
    klein: "h-[28vh] min-h-[220px]",
    mittel: "h-[40vh] min-h-[300px]",
    gross: "h-[60vh] min-h-[420px]",
  };

  return (
    <section className={`relative ${hoehen[hoehe] ?? hoehen.mittel} flex items-end overflow-hidden`}>
      {hatBild ? (
        <>
          {/* Das Bild im Kopf ist meist das grösste Element der Seite. Das
              fertige HTML lädt es schon vor (scripts/vorabzug.mjs), mit
              denselben Fassungen und `sizes` wie hier – sonst lüde der
              Browser es zweimal. */}
          <SpeicherBild bild={bild} className="absolute inset-0 w-full h-full object-cover" vorrang />
          <div className="absolute inset-0 bg-gradient-to-t from-background via-background/50 to-transparent" />
        </>
      ) : (
        <div aria-hidden className={`absolute inset-0 ${FARBGRUND}`} />
      )}
      <div className="relative z-10 container pb-8">
        <div className={EINBLENDEN}>
          <h1 className={`font-serif text-3xl md:text-5xl font-bold mb-2 ${textKlasse(farbeUeberschrift)}`}>
            {ueberschrift}
          </h1>
          {unterzeile && (
            // Die Unterzeile war fest in der Vereinsfarbe – jetzt einstellbar,
            // Vereinsfarbe bleibt die Voreinstellung.
            <p className={`text-lg font-medium ${textKlasse(farbeUnterzeile ?? "akzent")}`}>{unterzeile}</p>
          )}
        </div>
      </div>
    </section>
  );
}

/**
 * Der Seitenkopf in der Form der nachgebauten Vorlage.
 *
 * Alle Masse an der Vorlage gemessen, bei 390, 768 und 1440 px. Die Vorlage
 * kennt zwei Fassungen: mit Schlagwort (die Linie läuft rechts daneben weiter)
 * und ohne (die Linie steht allein über dem Titel, und unter dem Titel bleibt
 * deutlich mehr Luft). Die Titelzeile hat 24, 40 und 72 px bei einer
 * Zeilenhöhe von 1,35 – enger gesetzt wirkt eine zweizeilige Überschrift dort
 * gedrängt, wo die Vorlage ruhig steht.
 */
function SeitenkopfVorlage({ oberzeile, strich, ueberschrift, breite, hintergrund, textfarbe, schlagwortHoehe }: {
  oberzeile?: string; strich?: boolean; ueberschrift: string;
  breite?: Breite; hintergrund?: Hintergrund; textfarbe?: Textfarbe;
  schlagwortHoehe?: number;
}) {
  const mitWort = Boolean(oberzeile?.trim());
  // Auf den meisten Seiten der Vorlage liegt das Schlagwort auf einer 23 px
  // hohen Linie. Die Mitgliederseite setzt es stattdessen als Absatz mit
  // 30 px Höhe; der Titel steht dann 23 px darunter, und das Band beginnt
  // 81 statt 77 px über dem Schlagwort.
  const hoch = mitWort && Number(schlagwortHoehe) > 23 ? Math.round(Number(schlagwortHoehe)) : 0;
  return (
    <section
      style={hoch ? ({ "--wort-hoehe": `${hoch}px` } as React.CSSProperties) : undefined}
      className={`${flaechenKlasse(hintergrund)} ${
        hoch
          ? "pt-[80px] pb-[35px] min-[981px]:pt-[81px] min-[981px]:pb-[32px]"
          : mitWort
          ? "pt-[80px] pb-[35px] min-[981px]:pt-[77px] min-[981px]:pb-[32px]"
          // Ohne Schlagwort schiebt sich in der Vorlage der folgende Abschnitt
          // 54 px über das Band; sichtbar bleiben unter dem Titel 46/47 px.
          : "pt-[80px] pb-[46px] min-[981px]:pt-[81px] min-[981px]:pb-[47px]"
      }`}
    >
      <div className={breitenKlasse(breite)}>
        {hoch ? (
          <div className="[&>div]:min-h-[var(--wort-hoehe)]">
            <Oberzeile text={oberzeile} strich={strich} vorlage unten="mb-[23px]" />
          </div>
        ) : (
          <Oberzeile text={oberzeile} strich={strich} vorlage />
        )}
        <h1
          className={`font-serif font-normal text-[24px] md:text-[40px] min-[981px]:text-[72px] leading-[1.35] pb-[10px] ${UMBRUCH} ${textKlasse(textfarbe)}`}
        >
          {ueberschrift}
        </h1>
      </div>
    </section>
  );
}

export function Seitenkopf({
  oberzeile, oberzeileStrich, ueberschrift, text, ausrichtung, groesse, breite,
  abstandOben, abstandUnten, abstand, hintergrund, flaeche, textfarbe, stil, schlagwortHoehe,
}: Gemeinsam & {
  oberzeile?: string; ueberschrift: string; text?: string; ausrichtung?: "links" | "mitte";
  groesse?: Schriftgrad;
  /** Linie neben dem Schlagwort, wie auf vielen Vorlagen-Seiten. */
  oberzeileStrich?: boolean;
  /**
   * „vorlage": Abstände, Schriftgrade und Linie einer nachgebauten Vorlage
   * statt der eigenen. Ohne Angabe bleibt alles, wie es war.
   */
  stil?: "standard" | "vorlage";
  /** Nur mit „vorlage": Höhe der Schlagwortzeile in px (Vorgabe 23). */
  schlagwortHoehe?: number;
}) {
  if (stil === "vorlage") {
    return (
      <SeitenkopfVorlage
        oberzeile={oberzeile} strich={oberzeileStrich} ueberschrift={ueberschrift}
        breite={breite} hintergrund={hintergrund} textfarbe={textfarbe} schlagwortHoehe={schlagwortHoehe}
      />
    );
  }
  const mitte = ausrichtung === "mitte";
  const inneres = (
    <div className={`${EINBLENDEN} ${mitte ? "text-center" : ""}`}>
      <Oberzeile text={oberzeile} mitte={mitte} strich={oberzeileStrich} />
      <h1 className={`font-serif ${SCHRIFTGRAD[groesse ?? "gross"]} ${text ? "mb-4" : ""} ${textKlasse(textfarbe)}`}>
        {ueberschrift}
      </h1>
      {text && (
        <div
          className="text-muted-foreground leading-relaxed [&>p+p]:mt-4"
          dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(text) }}
        />
      )}
    </div>
  );

  // Ueber die ganze Breite: Der Grund liegt am Abschnitt, der Text bleibt in
  // seiner Spalte – sonst waere das Band nur so breit wie der Text.
  if (flaeche === "voll" && hintergrund && hintergrund !== "keine") {
    return (
      <section className={`${flaechenKlasse(hintergrund)} ${abstandKlasse(abstandOben, abstandUnten, abstand)}`}>
        <div className={breitenKlasse(breite)}>{inneres}</div>
      </section>
    );
  }

  return (
    <section className={`${breitenKlasse(breite)} ${abstandKlasse(abstandOben, abstandUnten, abstand)}`}>
      <div className={`${grundKlasse(hintergrund)} ${polsterung(hintergrund)}`}>{inneres}</div>
    </section>
  );
}
