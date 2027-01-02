import { createElement, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { SpeicherBild } from "@/components/SpeicherBild";
import { useSiteImage } from "@/hooks/useSiteImage";
import { useSprache } from "@/hooks/useSprache";
import { istFremdeAdresse, sicheresZiel } from "@/lib/linkziel";
import type { Formatiert } from "./typen";
import { kuerze, zerlege, type Stueck } from "./weiterlesen";

/* Was mehrere Bausteine der Website brauchen: Bilder, Verweise, Texte, Zeichen. */

/**
 * Ein Bild aus der Bildverwaltung. Fehlt es, hält eine graue Fläche den Platz
 * frei.
 *
 * @param schmuck Das Bild sagt nichts, was nicht danebensteht; Vorleseprogramme übergehen es.
 * @param sofort  Nicht erst beim Hinscrollen laden: nötig, wo sich erst aus dem Bild ergibt, wie breit sein Platz ist.
 * @param sizes   Nur nötig, wenn die Breite des Bildes aus seiner Höhe folgt.
 */
export function Bild({ schluessel, ausschnitt, schmuck, vorrang, sofort, sizes, klasse }: {
  schluessel: string; ausschnitt?: string; schmuck?: boolean; vorrang?: boolean; sofort?: boolean; sizes?: string; klasse?: string;
}) {
  const bild = useSiteImage(schluessel ?? "");
  const stil: CSSProperties | undefined = ausschnitt ? { objectPosition: ausschnitt } : undefined;
  if (!bild.src) return <span className={`ohnebild ${klasse ?? ""}`} aria-hidden="true" />;
  return (
    <SpeicherBild
      bild={bild}
      alt={schmuck ? "" : bild.alt}
      className={klasse}
      style={stil}
      vorrang={vorrang}
      loading={vorrang || sofort ? undefined : "lazy"}
      sizes={sizes ?? (vorrang ? "100vw" : "auto, 100vw")}
    />
  );
}

/** Ein Verweis auf eine eigene Seite oder nach außen. Ohne brauchbares Ziel bleibt nur der Inhalt stehen. */
export function Verweis({ ziel, children, ...rest }: {
  ziel?: string; children: ReactNode; className?: string; tabIndex?: number; "aria-hidden"?: boolean;
}) {
  const { t } = useSprache();
  const sicher = sicheresZiel(ziel);
  if (!sicher) return <span {...rest}>{children}</span>;
  return istFremdeAdresse(sicher)
    ? <a href={sicher} target="_blank" rel="noreferrer" {...rest}>{children}<span className="vorlesen"> {t.neuesFenster}</span></a>
    : <Link to={sicher} {...rest}>{children}</Link>;
}

/** Knopf oder unterstrichener Verweis; ohne Beschriftung oder Ziel erscheint nichts. */
export function Aufruf({ text, ziel, art = "mehr" }: { text?: string; ziel?: string; art?: "knopf" | "mehr" }) {
  if (!text?.trim() || !sicheresZiel(ziel)) return null;
  return <Verweis ziel={ziel} className={art}>{text}</Verweis>;
}

const zeichne = (stuecke: Stueck[]) => stuecke.map((s, i) => createElement(s.tag, {
  key: i, className: s.verborgen ? "rest" : undefined, dangerouslySetInnerHTML: { __html: s.html },
}));

/** Formatierter Text ohne eigenen Kasten: Die Absätze stehen direkt im umgebenden Element. */
export function Absaetze({ inhalt }: { inhalt: Formatiert }) {
  const stuecke = useMemo(() => (typeof inhalt === "string" ? zerlege(inhalt) : null), [inhalt]);
  return <>{stuecke ? zeichne(stuecke) : inhalt}</>;
}

/**
 * Ein Text, von dem zuerst nur der Anfang dasteht. „Weiterlesen“ klappt den
 * Rest auf, „Weniger“ wieder ein.
 *
 * @param davor  Steht im selben Feld über dem Text, etwa eine Überschrift.
 * @param danach Steht unter dem Text und bleibt immer sichtbar.
 */
export function GekuerzterText({ inhalt, klasse, davor, danach }: {
  inhalt: Formatiert; klasse?: string; davor?: ReactNode; danach?: ReactNode;
}) {
  const { t } = useSprache();
  const [offen, setOffen] = useState(false);
  const { stuecke, gekuerzt } = useMemo(
    () => (typeof inhalt === "string" ? kuerze(inhalt) : { stuecke: null, gekuerzt: false }),
    [inhalt],
  );

  const klappe = (feld: Element) => {
    setOffen(!offen);
    // Beim Einklappen rutschte sonst der nächste Abschnitt unter den Finger.
    if (offen && feld.getBoundingClientRect().top < 0) rolleZu(feld, 120);
  };
  return (
    <div className={[klasse, offen && "offen"].filter(Boolean).join(" ") || undefined}>
      {davor}
      {stuecke ? zeichne(stuecke) : inhalt}
      {gekuerzt && (
        <button
          type="button"
          className="mehr weiterlesen"
          aria-expanded={offen}
          onClick={(e) => klappe(e.currentTarget.parentElement!)}
        >
          {offen ? t.weniger : t.weiterlesen}
        </button>
      )}
      {danach}
    </div>
  );
}

const ruhig = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Rollt so, dass das Element mit Abstand unter der Menüleiste steht; ohne Bewegung, wenn das Gerät darum bittet. */
export function rolleZu(element: Element, abstand = 110) {
  window.scrollTo({
    top: element.getBoundingClientRect().top + window.scrollY - abstand,
    behavior: ruhig() ? "auto" : "smooth",
  });
}

const WEGE = {
  runter: "M10 4v12M4.5 10.5 10 16l5.5-5.5",
  hoch: "M10 16V4M4.5 9.5 10 4l5.5 5.5",
  links: "M12.5 4 6.5 10l6 6",
  rechts: "m7.5 4 6 6-6 6",
};

/** Die vier Pfeile der Website. */
export function Pfeil({ nach }: { nach: keyof typeof WEGE }) {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={WEGE[nach]} />
    </svg>
  );
}
