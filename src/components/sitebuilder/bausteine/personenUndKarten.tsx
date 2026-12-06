import { Link } from "react-router-dom";
import { ImageOff } from "lucide-react";
import { useSiteImage } from "@/hooks/useSiteImage";
import { SpeicherBild } from "@/components/SpeicherBild";
import { abstandKlasse, breitenKlasse, flaechenKlasse, type Breite, type Hintergrund } from "../gestaltung";
import { type Gemeinsam, Rahmen, SeitenBild, UMBRUCH } from "./gemeinsam";

/** Personen mit Bild und Karten mit Verweis. */

// ── Personen mit Bild ───────────────────────────────────────────────────────

/**
 * Ein Raster aus Porträts: Bild, Name, darunter eine Zeile dazu.
 *
 * Es gibt schon „Darstellungen" – das hängt aber an der Personenverwaltung und
 * zeigt, wer im Verein welche Figur spielt. Eine Mitgliederseite ist etwas
 * anderes: eine von Hand gepflegte Liste, die auch Plätze enthalten darf, für
 * die es (noch) kein Foto gibt. Genau die sind hier keine Lücke, sondern ein
 * leerer Rahmen – so steht es auch auf den Vorlagen.
 *
 * Vorher hatte ich dafür „Karten" genommen. Das sind Textkacheln mit Rahmen
 * und runden Ecken; Namen standen linksbündig, Bilder gab es keine. Mit der
 * Vorlage hatte das nichts zu tun.
 */
type Person = {
  name: string; rolle?: string; bildSchluessel?: string;
  /** Nur in der Form der Vorlage: Grösse des Bildes in Pixeln. */
  breite?: number; hoehe?: number;
  /** Nur in der Form der Vorlage: eine Spalte, die frei bleibt. */
  leer?: boolean;
  /**
   * Nur in der Form der Vorlage: Bild ohne Schatten. In der Vorlage haben
   * fünf der Portraits keinen.
   */
  schlicht?: boolean;
  /** Nur in der Form der Vorlage: Abstand zwischen Bild und Name in px (Vorgabe 20). */
  abstand?: number;
  /** Nur in der Form der Vorlage: Bild links in der Spalte statt mittig. */
  links?: boolean;
};

export function Personenbilder({
  personen, spalten, breite, abstandOben, abstandUnten, abstand,
  stil, jeSpalte, grund, luftOben, luftUnten, luftObenSchmal, luftUntenSchmal,
}: Pick<Gemeinsam, "breite" | "abstandOben" | "abstandUnten" | "abstand"> & {
  personen: Person[];
  spalten: "drei" | "vier";
  /** „vorlage": Anordnung und Masse der nachgebauten Vorlage, siehe `PersonenVorlage`. */
  stil?: "standard" | "vorlage";
  jeSpalte?: number;
  grund?: Hintergrund;
  luftOben?: number;
  luftUnten?: number;
  luftObenSchmal?: number;
  luftUntenSchmal?: number;
}) {
  const liste = personen ?? [];
  if (liste.length === 0) return null;

  if (stil === "vorlage") {
    return (
      <PersonenVorlage
        personen={liste} jeSpalte={jeSpalte} grund={grund} breite={breite}
        luftOben={luftOben} luftUnten={luftUnten}
        luftObenSchmal={luftObenSchmal} luftUntenSchmal={luftUntenSchmal}
      />
    );
  }

  return (
    <section className={`${breitenKlasse(breite)} ${abstandKlasse(abstandOben, abstandUnten, abstand)}`}>
      <div className={`grid grid-cols-2 gap-x-6 gap-y-10 ${spalten === "vier" ? "md:grid-cols-4" : "md:grid-cols-3"}`}>
        {liste.map((person, i) => (
          <figure key={i} className="text-center">
            <SeitenBild
              schluessel={person.bildSchluessel ?? ""}
              klasse="w-full aspect-square object-cover"
              verhaeltnis="aspect-square"
              beschriftung={person.name}
            />
            {/* Name und Taetigkeit an der Vorlage gemessen (1440 px): der Name
                als h3 in 25 px, Gewicht 500; die Taetigkeit als Absatz in
                14 px. Vorher stand beides als <span> in 18 und 12 px da --
                die Kachel wirkte dadurch deutlich kleinteiliger. Der Name ist
                eine Ueberschrift, kein Beschriftungstext: er gliedert die
                Seite, und die Vorlage setzt ihn auch so. */}
            <figcaption className="mt-3">
              <h3 className="font-serif text-[25px] font-medium leading-tight">{person.name}</h3>
              {person.rolle && (
                <p className="text-sm text-muted-foreground mt-0.5">{person.rolle}</p>
              )}
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}

/**
 * Portraits in der Anordnung der nachgebauten Vorlage.
 *
 * Dort steht jedes Bild in seiner eigenen Grösse – meist 236 × 236 px, manche
 * schmaler oder höher, eines quer über die ganze Spalte –, mittig in einer von
 * drei Spalten (29,666 % der Zeile, 5,5 % dazwischen). Rahmen und Schatten
 * stecken in den Bilddateien selbst. Darunter 20 px Luft, der Name in der
 * Serifenschrift (25 px, 20 auf dem Tablet, 18 auf dem Telefon), die
 * Tätigkeit in 14 px.
 *
 * Die Vorlage baut mit Zeilen aus drei Spalten, nicht mit einem Raster: In
 * einer Spalte können mehrere Personen untereinander stehen (`jeSpalte`), und
 * die Spalten einer Zeile sind nicht auf gleiche Höhe gebracht. Auf schmalen
 * Schirmen stehen die Spalten untereinander – Spalte für Spalte, also in
 * derselben Reihenfolge wie dort. 54 px zwischen den Zeilen, auf dem Telefon
 * 30 px zwischen Personen und 60 zwischen Zeilen. Gemessen bei 390, 768 und
 * 1440 px.
 */
function PersonenVorlage({
  personen, jeSpalte, grund, breite, luftOben, luftUnten, luftObenSchmal, luftUntenSchmal,
}: {
  personen: Person[]; jeSpalte?: number; grund?: Hintergrund; breite?: Breite;
  luftOben?: number; luftUnten?: number; luftObenSchmal?: number; luftUntenSchmal?: number;
}) {
  const je = Math.max(1, Math.round(Number(jeSpalte ?? 1)));
  const reihen: Person[][][] = [];
  for (let i = 0; i < personen.length; i += 3 * je) {
    const reihe = personen.slice(i, i + 3 * je);
    reihen.push([0, 1, 2].map((s) => reihe.slice(s * je, (s + 1) * je)));
  }
  const px = (wert: number | undefined, vorgabe: number) => `${Math.max(0, Number(wert ?? vorgabe))}px`;
  const stil = {
    "--luft-oben": px(luftOben, 27),
    "--luft-unten": px(luftUnten, 27),
    "--luft-oben-schmal": px(luftObenSchmal, 30),
    "--luft-unten-schmal": px(luftUntenSchmal, 30),
  } as React.CSSProperties;

  return (
    <section
      style={stil}
      className={`${flaechenKlasse(grund ?? "karte")} pt-[var(--luft-oben-schmal)] pb-[var(--luft-unten-schmal)] min-[981px]:pt-[var(--luft-oben)] min-[981px]:pb-[var(--luft-unten)]`}
    >
      <div className={breitenKlasse(breite ?? "sehr_breit")}>
        {reihen.map((reihe, r) => (
          <div
            key={r}
            className={`flex flex-col gap-[30px] min-[981px]:flex-row min-[981px]:gap-[5.5%] ${
              r > 0 ? "pt-[60px] min-[981px]:pt-[54px]" : ""
            }`}
          >
            {reihe.map((leute, s) => {
              const sichtbar = leute.filter((p) => !p.leer);
              return (
                // Eine leere Spalte hält auf dem Schirm ihren Platz frei, auf
                // dem Telefon verschwindet sie – sonst stünde dort eine Lücke.
                <div
                  key={s}
                  className={`min-w-0 flex-col gap-[30px] min-[981px]:w-[29.666%] ${sichtbar.length ? "flex" : "hidden min-[981px]:flex"}`}
                >
                  {sichtbar.map((person, i) => (
                    <figure key={i} className="text-center">
                      <BildInGroesse person={person} />
                      <figcaption style={{ marginTop: `${Math.max(0, Number(person.abstand ?? 20))}px` }}>
                        <h3 className={`font-serif font-normal text-[18px] md:text-[20px] min-[981px]:text-[25px] leading-[1.4] pb-[10px] ${UMBRUCH}`}>
                          {person.name}
                        </h3>
                        {person.rolle && <p className="text-[14px] leading-[1.6] text-[#666]">{person.rolle}</p>}
                      </figcaption>
                    </figure>
                  ))}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}

/** Ein Portrait in seiner eigenen Grösse, höchstens so breit wie die Spalte. */
function BildInGroesse({ person }: { person: Person }) {
  const bild = useSiteImage(person.bildSchluessel ?? "");
  const w = Number(person.breite) || 236;
  const h = Number(person.hoehe) || 236;
  // Der Schatten der Vorlage: 6 px nach rechts unten, 18 px weich, 30 % Schwarz.
  const schatten = person.schlicht ? "" : "shadow-[6px_6px_18px_0_rgba(0,0,0,0.3)]";
  if (bild.src) {
    return (
      <SpeicherBild
        bild={bild} alt={bild.alt || person.name} width={w} height={h} loading="lazy" sizes={`${w}px`}
        className={`${person.links ? "min-[981px]:ml-0 mx-auto" : "mx-auto"} block h-auto max-w-full ${schatten}`}
      />
    );
  }
  return (
    <div
      role="img"
      aria-label={`Platzhalter für ein Bild: ${person.name}`}
      className={`${person.links ? "min-[981px]:ml-0 mx-auto" : "mx-auto"} flex max-w-full flex-col items-center justify-center gap-1 border border-dashed border-muted-foreground/30 bg-muted/60 text-xs text-muted-foreground ${schatten}`}
      style={{ width: w, aspectRatio: `${w} / ${h}` }}
    >
      <ImageOff className="h-4 w-4 opacity-40" aria-hidden />
      {person.name}
    </div>
  );
}

// ── Karten ──────────────────────────────────────────────────────────────────

export function Karten({
  karten, spalten, ...rest
}: Gemeinsam & {
  karten: { titel: string; text: string; bildSchluessel?: string; ziel?: string }[];
  spalten: "zwei" | "drei";
}) {
  const liste = karten ?? [];
  if (liste.length === 0) return null;

  return (
    <Rahmen {...rest} breite={rest.breite ?? "breit"}>
      <div className={`grid gap-4 ${spalten === "zwei" ? "sm:grid-cols-2" : "sm:grid-cols-3"}`}>
        {liste.map((k, i) => (
          <Karte key={i} {...k} />
        ))}
      </div>
    </Rahmen>
  );
}

function Karte({ titel, text, bildSchluessel, ziel }: {
  titel: string; text: string; bildSchluessel?: string; ziel?: string;
}) {
  const inhalt = (
    <div className="rounded-lg border bg-card overflow-hidden h-full transition-shadow hover:shadow-md">
      {bildSchluessel && (
        <SeitenBild
          schluessel={bildSchluessel}
          klasse="w-full aspect-[3/2] object-cover"
          beschriftung={titel}
        />
      )}
      <div className="p-4">
        {/* Ohne Titel keine leere Zeile: Bildtafeln der Vorlage haben nur
            eine Erklärung unter dem Bild, keine Überschrift. */}
        {titel?.trim() && <h3 className="font-serif font-semibold mb-1">{titel}</h3>}
        {text && <p className="text-sm text-muted-foreground">{text}</p>}
      </div>
    </div>
  );

  if (!ziel) return inhalt;
  // Fremde Adressen als normaler Link, eigene über den Router – sonst lädt die
  // ganze Anwendung bei jedem internen Klick neu.
  return ziel.startsWith("http") ? (
    <a href={ziel} target="_blank" rel="noreferrer">{inhalt}</a>
  ) : (
    <Link to={ziel}>{inhalt}</Link>
  );
}
