import { Link } from "react-router-dom";
import { ImageOff } from "lucide-react";
import { useSiteImage } from "@/hooks/useSiteImage";
import { SpeicherBild } from "@/components/SpeicherBild";
import { abstandKlasse, breitenKlasse, flaechenKlasse, type Breite, type Hintergrund } from "../gestaltung";
import { type Gemeinsam, Rahmen, SeitenBild, UMBRUCH } from "./gemeinsam";
import { istFremdeAdresse, sicheresZiel } from "@/lib/linkziel";

/* Personen mit Bild und Karten mit Verweis. */

type Person = {
  name: string; rolle?: string; bildSchluessel?: string;
  /** Nur in der Form der Vorlage: Grösse des Bildes in Pixeln. */
  breite?: number; hoehe?: number;
  /** Nur in der Form der Vorlage: eine Spalte, die frei bleibt. */
  leer?: boolean;
  /** Nur in der Form der Vorlage: Bild ohne Schatten. */
  schlicht?: boolean;
  /** Nur in der Form der Vorlage: Abstand zwischen Bild und Name in px (Vorgabe 20). */
  abstand?: number;
  /** Nur in der Form der Vorlage: Bild links in der Spalte statt mittig. */
  links?: boolean;
};

/**
 * Ein Raster aus Porträts: Bild, Name, darunter eine Zeile dazu.
 *
 * Anders als „Darstellungen“ eine von Hand gepflegte Liste, unabhängig von der
 * Personenverwaltung; Plätze ohne Foto erscheinen als leerer Rahmen.
 */
export function Personenbilder({
  personen, spalten, breite, abstandOben, abstandUnten, abstand,
  stil, jeSpalte, grund, luftOben, luftUnten, luftObenSchmal, luftUntenSchmal,
}: Pick<Gemeinsam, "breite" | "abstandOben" | "abstandUnten" | "abstand"> & {
  personen: Person[];
  spalten: "drei" | "vier";
  /** „vorlage“: Anordnung und Masse der nachgebauten Vorlage, siehe `PersonenVorlage`. */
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
            {/* Der Name ist eine Ueberschrift, kein Beschriftungstext: Er
                gliedert die Seite. */}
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
 * Portraits in der Anordnung und den Massen der nachgebauten Vorlage.
 *
 * Jedes Bild steht in seiner eigenen Grösse mittig in einer von drei Spalten.
 * Gebaut wird mit Zeilen aus drei Spalten, nicht mit einem Raster: In einer
 * Spalte können mehrere Personen untereinander stehen (`jeSpalte`), und die
 * Spalten einer Zeile sind nicht auf gleiche Höhe gebracht. Auf schmalen
 * Schirmen folgen die Spalten aufeinander, in derselben Reihenfolge.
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

  const sicher = sicheresZiel(ziel);
  if (!sicher) return inhalt;
  // Fremde Adressen als normaler Link, eigene über den Router – sonst lädt die
  // ganze Anwendung bei jedem internen Klick neu.
  return istFremdeAdresse(sicher) ? (
    <a href={sicher} target="_blank" rel="noreferrer">{inhalt}</a>
  ) : (
    <Link to={sicher}>{inhalt}</Link>
  );
}
