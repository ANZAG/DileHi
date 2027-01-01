import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { RotateCw } from "lucide-react";
import type { Umriss, Wiese, Zeltplatz } from "./lagerflaeche";
import { zeltgroesse, type TentItem } from "./lagerzelte";
import type { Platzbild } from "./useLagerplan";

const FARBE = { mitglied: "#ffc124", mitgliedRand: "#c99200", verein: "#ffffff", rand: "#121212", mass: "#5a554b", eng: "#b42318" };
const RAND = 34;
const SCHRIFT = 13;
const ZEILE = 16;

const meter = (n: number) => (Math.round(n * 10) / 10).toString().replace(".", ",");

/** Ausschnitt des Platzes in Metern und wie viele Bildpunkte ein Meter bekommt. */
interface Ansicht {
  minX: number;
  minY: number;
  breite: number;
  tiefe: number;
  jeMeter: number;
}

function ansichtFuer(umriss: Umriss, platz: Wiese | undefined, breitePx: number, hoechstensPx: number): Ansicht {
  const minX = platz ? Math.min(0, umriss.minX) : umriss.minX;
  const minY = platz ? Math.min(0, umriss.minY) : umriss.minY;
  const breite = Math.max(4, Math.max(platz?.breite ?? 0, umriss.minX + umriss.breite) - minX);
  const tiefe = Math.max(3, Math.max(platz?.tiefe ?? 0, umriss.minY + umriss.tiefe) - minY);
  const jeMeter = Math.max(1, Math.min((breitePx - 2 * RAND) / breite, (hoechstensPx - 2 * RAND) / tiefe, 60));
  return { minX, minY, breite, tiefe, jeMeter };
}

const textbreite = (text: string, groesse = SCHRIFT) => text.length * groesse * 0.56;

interface Text {
  zeilen: string[];
  /** Ob die letzte Zeile die Größe nennt; sie steht etwas kleiner. */
  groesse: boolean;
  /** Bei schmalen, tiefen Zelten läuft der Text von unten nach oben. */
  hochkant: boolean;
}

/** So viel vom Namen, wie ins Zelt passt; sonst `null`, dann steht eine Nummer im Plan und der Name darunter. */
function beschrifte(z: TentItem, winkel: number, jeMeter: number): Text | null {
  const quer = Math.abs((winkel % 180) - 90) < 1;
  const schraeg = winkel % 90 !== 0;
  let b = (quer ? z.innerH : z.innerW) * jeMeter - 6;
  let h = (quer ? z.innerW : z.innerH) * jeMeter - 6;
  if (z.shape === "circle") b = h = z.innerW * jeMeter * 0.86;
  else if (schraeg) b = h = Math.min(b, h);
  const worte = z.label.split(/\s+/);
  const groesse = zeltgroesse(z);
  const passt = (zeilen: string[], breite: number, hoehe: number) =>
    zeilen.length * ZEILE <= hoehe && zeilen.every((t) => textbreite(t) <= breite);
  for (const hochkant of z.shape === "rect" && !schraeg && h > b ? [false, true] : [false]) {
    const [breite, hoehe] = hochkant ? [h, b] : [b, h];
    for (const zeilen of [[z.label], worte, ...(hochkant || h <= b ? [[worte[0]]] : [])]) {
      if (!passt(zeilen, breite, hoehe)) continue;
      const mit = passt([...zeilen, ""], breite, hoehe) && textbreite(groesse, 12) <= breite;
      return { zeilen: mit ? [...zeilen, groesse] : zeilen, groesse: mit, hochkant };
    }
  }
  return null;
}

interface ZeichnungProps {
  zelte: TentItem[];
  plaetze: Record<string, Zeltplatz>;
  umriss: Umriss;
  ansicht: Ansicht;
  wiese?: Wiese;
  bild?: Platzbild;
  eng: Set<string>;
  gewaehlt?: string | null;
  onZelt?: (id: string, e: PointerEvent<SVGGElement>) => void;
  onWaehle?: (id: string) => void;
}

/** Die Zeichnung selbst, in Bildpunkten, damit Schrift am Handy so groß bleibt wie am Rechner. */
function Zeichnung({ zelte, plaetze, umriss, ansicht, wiese, bild, eng, gewaehlt, onZelt, onWaehle }: ZeichnungProps) {
  const { jeMeter: s } = ansicht;
  const X = (m: number) => (m - ansicht.minX) * s + RAND;
  const Y = (m: number) => (m - ansicht.minY) * s + RAND;
  const breite = ansicht.breite * s + 2 * RAND;
  const hoehe = ansicht.tiefe * s + 2 * RAND;
  let nummer = 0;
  const links = X(umriss.minX);
  const rechts = X(umriss.minX + umriss.breite);
  const oben = Y(umriss.minY);
  const unten = Y(umriss.minY + umriss.tiefe);
  const schrift = { fontFamily: "inherit", textAnchor: "middle" as const, dominantBaseline: "central" as const, style: { userSelect: "none" as const, pointerEvents: "none" as const } };
  const masslinie = { stroke: FARBE.mass, strokeWidth: 1, fill: "none" };
  const mass = { ...schrift, fill: FARBE.mass, fontSize: SCHRIFT, stroke: "#fff", strokeWidth: 4, paintOrder: "stroke" };

  return (
    <svg
      width={breite} height={hoehe} viewBox={`0 0 ${breite} ${hoehe}`}
      style={{ display: "block", margin: "0 auto", overflow: "visible" }}
      role="group" aria-label={`Lagerplan, ${meter(umriss.breite)} mal ${meter(umriss.tiefe)} Meter`}
    >
      {bild && <image href={bild.url} x={X(0)} y={Y(0)} width={bild.breite * s} height={bild.tiefe * s} preserveAspectRatio="none" opacity={0.6} />}
      {!bild && wiese && <rect x={X(0)} y={Y(0)} width={wiese.breite * s} height={wiese.tiefe * s} rx={6} fill="#eef1e4" stroke="#b9c39b" />}

      {zelte.length > 0 && (
        <>
          <path {...masslinie} d={`M${links} ${oben - 14}H${rechts}M${links} ${oben - 18}v8M${rechts} ${oben - 18}v8`} />
          <text {...mass} x={(links + rechts) / 2} y={oben - 14}>{meter(umriss.breite)} m</text>
          <path {...masslinie} d={`M${rechts + 14} ${oben}V${unten}M${rechts + 10} ${oben}h8M${rechts + 10} ${unten}h8`} />
          <text {...mass} transform={`translate(${rechts + 14} ${(oben + unten) / 2}) rotate(90)`}>{meter(umriss.tiefe)} m</text>
        </>
      )}

      {zelte.map((z) => {
        const p = plaetze[z.id];
        const verein = z.category !== "member";
        const rand = eng.has(z.id) ? FARBE.eng : verein ? FARBE.rand : FARBE.mitgliedRand;
        const text = beschrifte(z, p.winkel, s);
        const zeilen = text?.zeilen ?? [String(++nummer)];
        const form = (w: number, h: number, stil: React.SVGProps<SVGRectElement & SVGEllipseElement>) =>
          z.shape === "circle"
            ? <ellipse rx={(w * s) / 2} ry={(h * s) / 2} {...stil} />
            : <rect x={(-w * s) / 2} y={(-h * s) / 2} width={w * s} height={h * s} rx={3} {...stil} />;
        return (
          <g
            key={z.id}
            data-zelt={z.id}
            transform={`translate(${X(p.cx)} ${Y(p.cy)})`}
            onPointerDown={onZelt && ((e) => onZelt(z.id, e))}
            onClick={onWaehle && (() => onWaehle(z.id))}
            style={onWaehle && { cursor: "grab" }}
            opacity={gewaehlt && gewaehlt !== z.id ? 0.75 : 1}
          >
            <g transform={`rotate(${p.winkel})`}>
              {z.guyRope > 0 && form(z.w, z.h, { fill: "transparent", stroke: rand, strokeDasharray: "4 3", opacity: 0.8 })}
              {form(z.innerW, z.innerH, { fill: verein ? FARBE.verein : FARBE.mitglied, stroke: rand, strokeWidth: eng.has(z.id) ? 2.5 : 1.25, strokeDasharray: z.category === "frei" ? "4 3" : undefined })}
            </g>
            {zeilen.map((zeile, i) => (
              <text
                key={i} {...schrift} y={(i - (zeilen.length - 1) / 2) * ZEILE} fill="#121212"
                fontSize={text?.groesse && i === zeilen.length - 1 ? 12 : SCHRIFT}
                fontWeight={!text || verein ? 600 : 400}
                transform={text?.hochkant ? "rotate(-90)" : undefined}
              >
                {zeile}
              </text>
            ))}
          </g>
        );
      })}
    </svg>
  );
}

/** Die Zelte, die im Plan nur eine Nummer tragen – in derselben Reihenfolge wie dort gezählt. */
function nummerierte(zelte: TentItem[], plaetze: Record<string, Zeltplatz>, jeMeter: number) {
  return zelte.filter((z) => !beschrifte(z, plaetze[z.id]?.winkel ?? 0, jeMeter));
}

interface Props {
  zelte: TentItem[];
  plaetze: Record<string, Zeltplatz>;
  umriss: Umriss;
  wiese?: Wiese;
  bild?: Platzbild;
  /** Kennungen der Zelte, an denen der Weg fehlt oder die über den Rand stehen. */
  eng: Set<string>;
  /** Größte Höhe in Bildpunkten. */
  hoechstens: number;
  /** Ohne diese Funktion lässt sich der Plan nur ansehen. */
  onVersetzt?: (id: string, platz: Zeltplatz) => void;
}

/**
 * Der Lagerplan von oben, mit Maus, Finger und Tastatur zu bedienen.
 *
 * Ein Finger auf dem Plan soll die Seite weiter scrollen können. Deshalb wählt
 * ein Tipp das Zelt erst aus; nur das gewählte folgt dem Finger. Die Maus darf
 * jedes Zelt sofort ziehen.
 */
export default function TentVisualizer({ zelte, plaetze, umriss, wiese, bild, eng, hoechstens, onVersetzt }: Props) {
  const huelle = useRef<HTMLDivElement>(null);
  const [breitePx, setBreitePx] = useState(0);
  const [gewaehlt, setGewaehlt] = useState<string | null>(null);
  const [zug, setZug] = useState<{ id: string; platz: Zeltplatz; ansicht: Ansicht } | null>(null);
  const abbruch = useRef<(() => void) | null>(null);

  useEffect(() => {
    const el = huelle.current;
    if (!el) return;
    const beobachter = new ResizeObserver(([eintrag]) => setBreitePx(eintrag.contentRect.width));
    beobachter.observe(el);
    return () => beobachter.disconnect();
  }, []);
  useEffect(() => () => abbruch.current?.(), []);

  const platz = bild ?? wiese;
  const ruhend = useMemo(() => ansichtFuer(umriss, platz, breitePx || 600, hoechstens), [umriss, platz, breitePx, hoechstens]);
  // Beim Ziehen bleibt der Ausschnitt stehen, sonst liefe der Plan unter dem Finger weg.
  const ansicht = zug?.ansicht ?? ruhend;
  const stand = zug ? { ...plaetze, [zug.id]: zug.platz } : plaetze;
  const auswahl = zelte.find((z) => z.id === gewaehlt);

  const beginne = useCallback((id: string, art: "schieben" | "drehen", e: PointerEvent) => {
    if (!onVersetzt || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.preventDefault();
    e.stopPropagation();
    const anfang = plaetze[id];
    const flaeche = huelle.current!.querySelector("svg")!.getBoundingClientRect();
    const mitte = {
      x: flaeche.left + RAND + (anfang.cx - ruhend.minX) * ruhend.jeMeter,
      y: flaeche.top + RAND + (anfang.cy - ruhend.minY) * ruhend.jeMeter,
    };
    const start = { x: e.clientX, y: e.clientY };
    let ziel = anfang;
    let bewegt = false;

    const bewege = (ev: globalThis.PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      if (!bewegt && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < 4) return;
      bewegt = true;
      if (art === "schieben") {
        const grenze = (wert: number, von: number, laenge: number) =>
          Math.min(von + laenge + RAND / ruhend.jeMeter, Math.max(von - RAND / ruhend.jeMeter, wert));
        ziel = {
          ...anfang,
          cx: Math.round(grenze(anfang.cx + (ev.clientX - start.x) / ruhend.jeMeter, ruhend.minX, ruhend.breite) * 10) / 10,
          cy: Math.round(grenze(anfang.cy + (ev.clientY - start.y) / ruhend.jeMeter, ruhend.minY, ruhend.tiefe) * 10) / 10,
        };
      } else {
        const grad = (Math.atan2(ev.clientY - mitte.y, ev.clientX - mitte.x) * 180) / Math.PI + 90;
        const schritt = ev.shiftKey ? 1 : 5;
        ziel = { ...anfang, winkel: (((Math.round(grad / schritt) * schritt) % 360) + 360) % 360 };
      }
      setZug({ id, platz: ziel, ansicht: ruhend });
    };
    const ende = (ev: globalThis.PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      abbruch.current?.();
      if (ev.type === "pointercancel") return;
      if (!bewegt && art === "drehen") ziel = { ...anfang, winkel: (anfang.winkel + 45) % 360 };
      if (ziel !== anfang) onVersetzt(id, ziel);
    };
    abbruch.current?.();
    abbruch.current = () => {
      window.removeEventListener("pointermove", bewege);
      window.removeEventListener("pointerup", ende);
      window.removeEventListener("pointercancel", ende);
      abbruch.current = null;
      setZug(null);
    };
    window.addEventListener("pointermove", bewege);
    window.addEventListener("pointerup", ende);
    window.addEventListener("pointercancel", ende);
    setGewaehlt(id);
  }, [onVersetzt, plaetze, ruhend]);

  const perTaste = (z: TentItem) => (e: KeyboardEvent) => {
    const p = plaetze[z.id];
    const schritt = e.shiftKey ? 0.1 : 0.5;
    const ziel: Record<string, Zeltplatz> = {
      ArrowLeft: { ...p, cx: p.cx - schritt }, ArrowRight: { ...p, cx: p.cx + schritt },
      ArrowUp: { ...p, cy: p.cy - schritt }, ArrowDown: { ...p, cy: p.cy + schritt },
      ...(z.shape === "rect" && { r: { ...p, winkel: (p.winkel + 15) % 360 } }),
    };
    if (e.key === "Escape") setGewaehlt(null);
    else if (ziel[e.key]) onVersetzt?.(z.id, ziel[e.key]);
    else return;
    e.preventDefault();
  };

  const liste = nummerierte(zelte, plaetze, ruhend.jeMeter);
  const p = auswahl && stand[auswahl.id];

  return (
    <div>
      <div
        ref={huelle}
        className="lagerplan-flaeche"
        style={{ position: "relative" }}
        onPointerDown={(e) => { if (!(e.target as Element).closest("[data-zelt]")) setGewaehlt(null); }}
      >
        <Zeichnung
          zelte={zelte} plaetze={stand} umriss={umriss} ansicht={ansicht} wiese={wiese} bild={bild} eng={eng} gewaehlt={gewaehlt}
          onWaehle={onVersetzt && setGewaehlt}
          onZelt={onVersetzt && ((id, e) => { if (e.pointerType !== "touch") beginne(id, "schieben", e); })}
        />
        {onVersetzt && zelte.length > 0 && (
          // So groß wie die Zeichnung und mittig wie sie: Darin liegt der Griff genau über dem Zelt.
          <div
            style={{
              position: "absolute", top: 0, left: "50%", transform: "translateX(-50%)", pointerEvents: "none",
              width: ansicht.breite * ansicht.jeMeter + 2 * RAND, height: ansicht.tiefe * ansicht.jeMeter + 2 * RAND,
            }}
          >
            {zelte.map((z) => {
              const da = z.id === gewaehlt && p;
              const ort = da ? p : stand[z.id];
              const breite = Math.max(44, z.w * ansicht.jeMeter);
              const hoehe = Math.max(44, z.h * ansicht.jeMeter);
              return (
                <div
                  key={z.id}
                  data-zelt={z.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`${z.label}, ${zeltgroesse(z)}. Pfeiltasten verschieben${z.shape === "rect" ? ", R dreht" : ""}.`}
                  aria-pressed={!!da}
                  onFocus={() => setGewaehlt(z.id)}
                  onKeyDown={perTaste(z)}
                  onPointerDown={da ? (e) => beginne(z.id, "schieben", e) : undefined}
                  style={{
                    position: "absolute", width: breite, height: hoehe,
                    left: (ort.cx - ansicht.minX) * ansicht.jeMeter + RAND - breite / 2,
                    top: (ort.cy - ansicht.minY) * ansicht.jeMeter + RAND - hoehe / 2,
                    transform: `rotate(${ort.winkel}deg)`,
                    borderRadius: z.shape === "circle" ? "50%" : 6,
                    pointerEvents: da ? "auto" : "none", touchAction: "none", cursor: zug ? "grabbing" : "grab",
                    outline: da ? "2px solid #121212" : "none", outlineOffset: 2,
                  }}
                >
                  {da && z.shape === "rect" && (
                    <span
                      onPointerDown={(e) => beginne(z.id, "drehen", e)}
                      title="Drehen: tippen oder ziehen"
                      style={{ position: "absolute", left: "50%", top: -46, width: 44, height: 44, marginLeft: -22, display: "grid", placeItems: "center", touchAction: "none", cursor: "grab" }}
                    >
                      <span style={{ display: "grid", placeItems: "center", width: 32, height: 32, borderRadius: "50%", background: "#121212", color: "#fff" }}>
                        <RotateCw size={17} aria-hidden />
                      </span>
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {onVersetzt && zelte.length > 0 && (
        <p className="lagerplan-hilfe mt-2 text-center text-sm" aria-live="polite">
          {auswahl
            ? <><b>{auswahl.label}</b> {zeltgroesse(auswahl)}{auswahl.guyRope > 0 && `, Seile ${meter(auswahl.guyRope)} m`}</>
            : "Zelt antippen, dann verschieben oder drehen."}
        </p>
      )}
      {liste.length > 0 && (
        <ol className="lagerplan-liste mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
          {liste.map((z, i) => <li key={z.id}><b>{i + 1}</b> {z.label}, {zeltgroesse(z)}</li>)}
        </ol>
      )}

      {/* Fester Maßstab fürs Papier, unabhängig von der Breite des Geräts. */}
      <div hidden data-druckplan>
        <Zeichnung zelte={zelte} plaetze={plaetze} umriss={umriss} wiese={wiese} bild={bild} eng={new Set()} ansicht={ansichtFuer(umriss, platz, DRUCK.breite, DRUCK.hoehe)} />
        <ol>
          {nummerierte(zelte, plaetze, ansichtFuer(umriss, platz, DRUCK.breite, DRUCK.hoehe).jeMeter)
            .map((z) => <li key={z.id}>{z.label}, {zeltgroesse(z)}</li>)}
        </ol>
      </div>
    </div>
  );
}

const DRUCK = { breite: 980, hoehe: 600 };
