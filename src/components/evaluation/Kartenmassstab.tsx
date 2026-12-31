import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { zahlAus } from "@/lib/geld";
import { sucheLeiste } from "./massstabsleiste";

/** Strecken, die Karten in der Größe eines Lagerplatzes an ihren Maßstab schreiben. */
const UEBLICH = [5, 10, 20, 50, 100, 200];

interface Ausschnitt {
  /** Mitte im Bild, in Bildpunkten. */
  x: number;
  y: number;
  breite: number;
}

const zwischen = (n: number, von: number, bis: number) => Math.min(Math.max(n, von), Math.max(von, bis));

/**
 * Maßstab von der Leiste ablesen, die an jedem Bildschirmfoto einer Karte hängt:
 * Die Leiste ist vergrößert zu sehen, zwei Striche kommen an ihre Enden, und ein
 * Tipp auf die Zahl daneben genügt. Findet sich die Leiste von selbst, sitzen
 * die Striche schon richtig.
 *
 * @param onMassstab Erhält die Bildpunkte je Meter.
 */
export default function Kartenmassstab({ url, groesse, onMassstab }: {
  url: string;
  groesse: { breite: number; hoehe: number };
  onMassstab: (bildpunkteJeMeter: number) => void;
}) {
  const { breite, hoehe } = groesse;
  const lupe = useRef<HTMLDivElement>(null);
  const [gefunden, setGefunden] = useState<boolean | null>(null);
  const [aus, setAus] = useState<Ausschnitt | null>(null);
  const [enden, setEnden] = useState<[number, number]>([0, 0]);
  const [eigene, setEigene] = useState("");

  /** Stellt die Lupe auf eine angetippte Stelle, mit den Strichen links und rechts davon. */
  const schaueHin = (x: number, y: number) => {
    const weite = zwischen(breite / 5, 200, 640);
    // Am Rand sitzt die Leiste nie ganz außen; so bleibt der Ausschnitt voller Bild.
    const mitte = zwischen(x, weite / 2, breite - weite / 2);
    setAus({ x: mitte, y, breite: weite });
    setEnden([mitte - weite / 4, mitte + weite / 4]);
  };

  useEffect(() => {
    let abgebrochen = false;
    setGefunden(null);
    sucheLeiste(url).then((leiste) => {
      if (abgebrochen) return;
      setGefunden(!!leiste);
      if (leiste) {
        setAus({ x: (leiste.x0 + leiste.x1) / 2, y: leiste.y, breite: (leiste.x1 - leiste.x0) * 2.2 });
        setEnden([leiste.x0, leiste.x1]);
      } else schaueHin(breite * 0.88, hoehe * 0.97);
    });
    return () => { abgebrochen = true; };
    // Nur ein anderes Bild wird neu durchsucht.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  if (!aus) return <p className="text-sm" aria-live="polite">Der Maßstab wird gesucht …</p>;

  const links = aus.x - aus.breite / 2;
  const laenge = Math.abs(enden[1] - enden[0]);
  const anteil = (x: number) => ((x - links) / aus.breite) * 100;
  const setze = (welches: 0 | 1, x: number) =>
    setEnden((alt) => (welches === 0 ? [zwischen(x, links, alt[1] - 4), alt[1]] : [alt[0], zwischen(x, alt[0] + 4, links + aus.breite)]));
  const ziehe = (welches: 0 | 1) => (e: React.PointerEvent) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const r = lupe.current!.getBoundingClientRect();
    setze(welches, links + ((e.clientX - r.left) / r.width) * aus.breite);
  };
  const taste = (welches: 0 | 1) => (e: React.KeyboardEvent) => {
    const schritt = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!schritt) return;
    e.preventDefault();
    setze(welches, enden[welches] + schritt * (e.shiftKey ? 10 : 1));
  };
  const uebernimm = (meter: number) => { if (meter > 0 && laenge > 0) onMassstab(laenge / meter); };

  return (
    <div className="space-y-3">
      <p className="text-sm" aria-live="polite">
        {gefunden
          ? "Das ist der Maßstab der Karte. Sitzen die beiden Striche an seinen Enden?"
          : "Zieh die beiden Striche an die Enden des Maßstabs. Siehst du ihn hier nicht, tippe unten im Bild darauf."}
      </p>
      <div className="relative w-full max-w-2xl select-none overflow-hidden rounded-lg bg-muted" style={{ aspectRatio: "100 / 34" }} ref={lupe}>
        <svg className="block h-full w-full" viewBox={`${links} ${aus.y - aus.breite * 0.17} ${aus.breite} ${aus.breite * 0.34}`} preserveAspectRatio="xMidYMid slice" role="img" aria-label="Maßstab der Karte, vergrößert">
          <image href={url} width={breite} height={hoehe} />
        </svg>
        {([0, 1] as const).map((welches) => (
          <button
            key={welches} type="button" role="slider"
            className="group absolute inset-y-0 -ml-6 w-12 cursor-ew-resize touch-none focus-visible:outline-none" style={{ left: `${anteil(enden[welches])}%` }}
            aria-label={welches === 0 ? "Linkes Ende des Maßstabs" : "Rechtes Ende des Maßstabs"}
            aria-valuemin={Math.round(links)} aria-valuemax={Math.round(links + aus.breite)} aria-valuenow={Math.round(enden[welches])}
            onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)} onPointerMove={ziehe(welches)} onKeyDown={taste(welches)}
          >
            <span className="absolute inset-y-0 left-1/2 w-[3px] -translate-x-1/2 bg-[#ffc124] ring-1 ring-[#121212]/75" />
            <span className="absolute bottom-2.5 left-1/2 h-7 w-7 -translate-x-1/2 rounded-full bg-[#ffc124] ring-2 ring-[#121212] group-focus-visible:ring-4" />
          </button>
        ))}
      </div>

      <p className="text-sm" id="massstab-zahl">Welche Zahl steht daran?</p>
      <div className="flex flex-wrap gap-2" role="group" aria-labelledby="massstab-zahl">
        {UEBLICH.map((m) => <Button key={m} type="button" variant="outline" className="h-11" onClick={() => uebernimm(m)}>{m} m</Button>)}
      </div>
      <form className="flex flex-wrap items-center gap-2 text-sm" onSubmit={(e) => { e.preventDefault(); uebernimm(zahlAus(eigene)); }}>
        <Input className="w-24" inputMode="decimal" autoComplete="off" aria-label="Andere Zahl in Metern" placeholder="andere" value={eigene} onChange={(e) => setEigene(e.target.value)} />
        <span>m</span>
        <Button type="submit" variant="outline" className="h-11" disabled={!(zahlAus(eigene) > 0)}>Übernehmen</Button>
      </form>

      <div className="relative w-fit max-w-full cursor-pointer overflow-hidden rounded-lg" onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        schaueHin(((e.clientX - r.left) / r.width) * breite, ((e.clientY - r.top) / r.height) * hoehe);
      }}>
        <img src={url} alt="Bild vom Platz" className="block max-w-full" style={{ maxHeight: "60vh" }} />
        <i aria-hidden className="absolute rounded ring-2 ring-[#ffc124] outline outline-1 outline-[#121212]" style={{ left: `${(links / breite) * 100}%`, width: `${(aus.breite / breite) * 100}%`, top: `${((aus.y - aus.breite * 0.17) / hoehe) * 100}%`, height: `${((aus.breite * 0.34) / hoehe) * 100}%` }} />
      </div>
    </div>
  );
}
