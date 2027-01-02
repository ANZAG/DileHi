import type { Bodenzeichen } from "@/lib/spiele/anleitung";
import {
  FELDER, KREISBREITE, SIEBENECK, SPHAEREN, TIERKREIS, WELT, ZABEL, brettVon, imKreis, istFlaeche, istHausbrett, istSchachbrett, siebeneckEcke, spalteReihe,
  type Brettart, type Schachbrett,
} from "@/lib/spiele/bretter";
import { dreieck } from "@/lib/spiele/lage";
import { JAHRESZEITEN, NAME, PLANETEN } from "@/lib/spiele/typen";
import { Boden } from "./Platz";

/** Das leere Brett mit Linien, Häusern oder Feldern. */
export function Brettgrund({ art, boden }: { art: Brettart; boden?: readonly Bodenzeichen[] }) {
  const brett = brettVon(art);
  if (istFlaeche(art)) return <Boden art={art} {...brett} zeichen={boden ?? []} />;
  if (art === "welt") return <Weltkreis />;
  if (art === "sphaeren") return <Himmelskreise />;
  if (art === "planeten") return <Siebeneck />;
  return (
    <g className="grund">
      <rect className="holz" width={brett.breite} height={brett.hoehe} rx={5} />
      {istSchachbrett(art) && <Felder art={art} />}
      {(art === "zabel" || art === "zabel-28") && <Haeuser art={art} />}
      {brett.linien.map((l, i) => <line key={i} x1={l[0]} y1={l[1]} x2={l[2]} y2={l[3]} />)}
      {!istSchachbrett(art) && !istHausbrett(art) && [...brett.punkte].map(([ort, p]) => <circle key={ort} className="punkt" cx={p.x} cy={p.y} r={2.2} />)}
    </g>
  );
}

/** Beim Kurierspiel liegt links vorn ein helles Feld, auf den anderen Brettern ein dunkles. */
const istDunkel = (art: Schachbrett, ort: string) => { const [s, r] = spalteReihe(ort); return (s + r) % 2 === (art === "kurier" ? 1 : 0); };

function Felder({ art }: { art: Schachbrett }) {
  const brett = brettVon(art);
  const [spalten, reihen] = FELDER[art];
  const felder = [...brett.punkte];
  const feld = felder[0][1].y - felder[1][1].y;
  const links = felder[0][1].x - feld / 2;
  const oben = brett.hoehe - links - reihen * feld;
  const [rechts, unten] = [links + spalten * feld, oben + reihen * feld];
  return (
    <>
      <rect className="hellfeld" x={links} y={oben} width={spalten * feld} height={reihen * feld} />
      {felder.filter(([ort]) => istDunkel(art, ort)).map(([ort, p]) => <rect key={ort} className="dunkelfeld rot" x={p.x - feld / 2} y={p.y - feld / 2} width={feld} height={feld} />)}
      {/* Die Linien trennen die vier Ecken, damit jeder sieht, wohin seine Bauern laufen. */}
      {art === "schach-vier" && <><line className="quer schwarz" x1={links} y1={oben} x2={rechts} y2={unten} /><line className="quer weiss" x1={links} y1={unten} x2={rechts} y2={oben} /></>}
      {felder.filter(([ort]) => spalteReihe(ort)[1] === 0).map(([ort, p]) => <text key={ort} x={p.x} y={brett.hoehe - 2.6}>{ort[0]}</text>)}
      {felder.filter(([ort]) => ort.startsWith("a")).map(([ort, p]) => <text key={`z${ort}`} x={4.5} y={p.y + 1.6}>{ort.slice(1)}</text>)}
    </>
  );
}

function Haeuser({ art }: { art: "zabel" | "zabel-28" }) {
  const brett = brettVon(art);
  return (
    <>
      <rect className="steg" x={(brett.breite - ZABEL.steg) / 2} width={ZABEL.steg} height={brett.hoehe} />
      {[...brett.punkte].map(([haus, p]) => (
        <g key={haus}>
          <polygon className={Number(haus) % 2 ? "dunkelfeld" : "hellfeld"} points={dreieck(art, haus)} />
          <text x={p.x} y={p.y > brett.hoehe / 2 ? brett.hoehe - 3.4 : 7.4}>{haus}</text>
        </g>
      ))}
    </>
  );
}

/** Ein Stück eines Rings zwischen zwei Winkeln, als Weg für SVG. */
function ringstueck(mitte: number, aussen: number, innen: number, von: number, bis: number) {
  const [a, b, c, d] = [imKreis(mitte, aussen, von), imKreis(mitte, aussen, bis), imKreis(mitte, innen, bis), imKreis(mitte, innen, von)];
  return `M${a.x} ${a.y}A${aussen} ${aussen} 0 0 0 ${b.x} ${b.y}L${c.x} ${c.y}A${innen} ${innen} 0 0 1 ${d.x} ${d.y}Z`;
}

/** Breite eines Viertels von „Die Welt“ und eines seiner Häuser, in Grad. */
const VIERTEL = 90;
const HAUS = VIERTEL / 6;

function Weltkreis() {
  const { mass, ring } = WELT;
  const mitte = mass / 2;
  const innen = 50;
  return (
    <g className="grund">
      <circle className="holz" cx={mitte} cy={mitte} r={mitte - 2} />
      {JAHRESZEITEN.map((farbe, i) => (
        <g key={farbe} className={`viertel ${farbe}`}>
          {Array.from({ length: 6 }, (_, n) => <path key={n} className={n % 2 ? "haus matt" : "haus"} d={ringstueck(mitte, ring + 2, innen, i * VIERTEL + n * HAUS, i * VIERTEL + (n + 1) * HAUS)} />)}
          <path className="feld" d={ringstueck(mitte, innen - 4, 1, i * VIERTEL + 2, (i + 1) * VIERTEL - 2)} />
        </g>
      ))}
      {[...brettVon("welt").punkte.keys()].map((haus) => { const p = imKreis(mitte, ring + 7, (Number(haus) - 0.5) * HAUS); return <text key={haus} x={p.x} y={p.y + 1.6}>{((Number(haus) - 1) % 6) + 1}</text>; })}
    </g>
  );
}

const ZEICHEN = 360 / TIERKREIS.length;

function Himmelskreise() {
  const { mass, aussen, innen, felder } = SPHAEREN;
  const mitte = mass / 2;
  return (
    <g className="grund himmel">
      <circle className="holz" cx={mitte} cy={mitte} r={mitte - 2} />
      {TIERKREIS.map((name, i) => {
        const winkel = 90 + (i + 0.5) * ZEICHEN;
        const p = imKreis(mitte, aussen + 11, winkel);
        // Am Rand entlang geschrieben; in der unteren Hälfte gedreht, damit nichts auf dem Kopf steht.
        const unten = winkel > 180 && winkel < 360;
        return (
          <g key={name}>
            <path className={i % 2 ? "zeichen" : "zeichen matt"} d={ringstueck(mitte, aussen, innen, 90 + i * ZEICHEN, 90 + (i + 1) * ZEICHEN)} />
            <text transform={`translate(${p.x} ${p.y}) rotate(${(unten ? 270 : 90) - winkel})`} y={1.8}>{name}</text>
          </g>
        );
      })}
      {felder.map((anzahl, kreis) => {
        const r = aussen - kreis * KREISBREITE;
        return (
          <g key={anzahl}>
            <circle className="bahn" cx={mitte} cy={mitte} r={r} />
            {Array.from({ length: anzahl }, (_, n) => { const grad = 90 + (n * 360) / anzahl; const [a, b] = [imKreis(mitte, r, grad), imKreis(mitte, r - KREISBREITE, grad)]; return <line key={n} className={n % (anzahl / 12) ? "fein" : undefined} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />; })}
          </g>
        );
      })}
      <circle className="bahn erde" cx={mitte} cy={mitte} r={innen} />
      <text className="wort" x={mitte} y={mitte + 2}>Erde</text>
    </g>
  );
}

function Siebeneck() {
  const { mass, seiten, jeSeite } = SIEBENECK;
  const mitte = mass / 2;
  const ecken = Array.from({ length: seiten }, (_, n) => siebeneckEcke(n));
  const { punkte, stein } = brettVon("planeten");
  return (
    <g className="grund siebeneck">
      <polygon className="holz" points={ecken.map((e) => `${e.x},${e.y}`).join(" ")} />
      {PLANETEN.map((planet, seite) => (
        <g key={planet} className={`seite ${planet}`}>
          {Array.from({ length: jeSeite }, (_, n) => {
            const { x, y, innen } = punkte.get(String(seite * jeSeite + n + 1))!;
            const [ix, iy] = innen!;
            const punkt = (quer: number, tief: number) => `${x - iy * quer + ix * tief},${y + ix * quer + iy * tief}`;
            return <polygon key={n} className={n % 2 ? "haus" : "haus matt"} points={`${punkt(-stein, 0)} ${punkt(stein, 0)} ${punkt(0, 6 * stein + 4)}`} />;
          })}
          <Seitenname planet={planet} seite={seite} mitte={mitte} />
        </g>
      ))}
    </g>
  );
}

function Seitenname({ planet, seite, mitte }: { planet: (typeof PLANETEN)[number]; seite: number; mitte: number }) {
  const p = imKreis(mitte, 52, 90 + (seite * 360) / SIEBENECK.seiten);
  return <><circle className="siegel" cx={p.x} cy={p.y - 1} r={2.6} /><text x={p.x} y={p.y + 7}>{NAME[planet]}</text></>;
}
