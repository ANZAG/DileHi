import { useMemo } from "react";
import { BRETTSPIELE, istBrettspiel } from "@/lib/spiele";
import type { Bodenzeichen } from "@/lib/spiele/anleitung";
import { ZABEL, brettVon, istFlaeche, spalteReihe, type Brettart } from "@/lib/spiele/bretter";
import { ablagehoehe, dreieck, liegtDaneben, steinlagen } from "@/lib/spiele/lage";
import { schachziele } from "@/lib/spiele/schach";
import { ZIEL, aufBrett, type Farbe, type Figurenart, type Stein } from "@/lib/spiele/typen";
import { Boden, Sachbild } from "./Platz";

interface Brettprops {
  art: Brettart;
  steine: readonly Stein[];
  /** Das Spiel, dessen Eigenheiten zu sehen sind: der Hase, die aufeinanderliegenden Paare. */
  regeln?: string;
  /** Was auf einer freien Fläche fest eingezeichnet ist. */
  boden?: readonly Bodenzeichen[];
  /** Platz neben dem Brett für Steine in der Hand und geschlagene. */
  ablage?: boolean;
  /** Hervorgehobene Punkte. */
  zeige?: readonly string[];
  /** Punkte, die nur manchmal gelten, etwa beim ersten Zug. */
  blass?: readonly string[];
  /** Zeigt, wohin diese Schachfigur um 1300 zieht. */
  gang?: Stein;
  /** Wege vom alten zum neuen Ort, für Bilder, die sich nicht bewegen. */
  pfeile?: { x: number; y: number }[][];
  gewaehlt?: string;
  tippbar?: ReadonlySet<string>;
  tippe?: (ort: string) => void;
  /** Für Vorleseprogramme. */
  beschreibung: string;
}

/** Spiele mit demselben Aussehen teilen sich den Anfang ihres Namens. */
const istHasenjagd = (regeln?: string) => !!regeln?.startsWith("hasenjagd");

/** Ein Spielbrett mit seinen Steinen, in Millimetern gezeichnet; Steine gleiten an ihren neuen Ort. */
export function Brett({ art, steine, regeln, boden, ablage = false, zeige = [], blass = [], gang, pfeile = [], gewaehlt, tippbar, tippe, beschreibung }: Brettprops) {
  const brett = brettVon(art);
  const frei = istFlaeche(art);
  const rand = ablage && !frei ? ablagehoehe(art) : 0;
  const lagen = useMemo(() => steinlagen(art, steine, regeln === "doblet"), [art, steine, regeln]);
  // Jeder Stein behält seinen Platz in der Zeichnung, sonst gleitet er nicht, sondern springt.
  const geordnet = useMemo(() => steine.filter((s) => !istFlaeche(art) || !liegtDaneben(s)).sort((a, b) => a.id.localeCompare(b.id, "de", { numeric: true })), [art, steine]);
  const gangfelder = gang ? schachziele(gang, new Map(), "1300") : [];
  const goldene = [...zeige, ...gangfelder.filter((z) => !z.erster).map((z) => z.feld)];
  const helle = [...blass, ...gangfelder.filter((z) => z.erster && !goldene.includes(z.feld)).map((z) => z.feld)];
  const belegt = useMemo(() => aufBrett(steine), [steine]);
  const seitenfarbe: Farbe | null = istBrettspiel(regeln) && BRETTSPIELE[regeln].brett === art && tippbar?.has(ZIEL) ? (steine.find((s) => s.id === gewaehlt)?.farbe ?? null) : null;
  return (
    <svg className={`brett ${frei ? `auf-${art}` : art}`} viewBox={`0 ${-rand} ${brett.breite} ${brett.hoehe + 2 * rand}`} role={tippe ? "group" : "img"} aria-label={beschreibung}>
      <Brettgrund art={art} boden={boden} />
      {geordnet.map((s) => {
        const { x, y, dreh = 0 } = lagen.get(s.id)!;
        return (
          <g key={s.id} className={`stein ${s.farbe} ${s.id === gewaehlt ? "gewaehlt" : ""} ${liegtDaneben(s) ? "daneben" : ""}`} style={{ transform: `translate(${x}px,${y}px)${dreh ? ` rotate(${dreh}deg)` : ""}` }}>
            <Steinbild stein={s} radius={brett.stein} hase={istHasenjagd(regeln) && s.farbe === "hell"} />
          </g>
        );
      })}
      {goldene.map((ort) => brett.punkte.has(ort) && <Marke key={ort} art={art} ort={ort} belegt={belegt.has(ort)} />)}
      {helle.map((ort) => <g key={ort} className="nur-blass"><Marke art={art} ort={ort} belegt={false} /></g>)}
      {pfeile.map(([von, nach], i) => <path key={i} className="pfeil" d={pfeilweg(von, nach, brett.stein)} />)}
      {tippe && [...brett.punkte.keys()].filter((ort) => tippbar?.has(ort)).map((ort) => {
        const stein = belegt.get(ort) ?? belegt.get(`${ort}+`);
        return <Tippfeld key={ort} art={art} ort={ort} name={`${ort}, ${stein ? steinname(stein) : "frei"}`} tippe={tippe} />;
      })}
      {tippe && seitenfarbe && (
        <rect className="tippfeld hinaus" {...knopf("Stein hinausnehmen", () => tippe(ZIEL))} x={brett.breite / 2} y={seitenfarbe === "hell" ? brett.hoehe + 2 : 2 - rand} width={brett.breite / 2} height={rand - 4} rx={6} />
      )}
    </svg>
  );
}

/** Ein Strich bis kurz vor den Stein, mit Spitze. */
function pfeilweg(von: { x: number; y: number }, nach: { x: number; y: number }, radius: number) {
  const winkel = Math.atan2(nach.y - von.y, nach.x - von.x);
  const ende = { x: nach.x - Math.cos(winkel) * (radius + 2), y: nach.y - Math.sin(winkel) * (radius + 2) };
  const fluegel = (seite: number) => `${ende.x - 6 * Math.cos(winkel + seite * 0.6)} ${ende.y - 6 * Math.sin(winkel + seite * 0.6)}`;
  return `M${von.x} ${von.y}L${ende.x} ${ende.y}M${fluegel(1)}L${ende.x} ${ende.y}L${fluegel(-1)}`;
}

const steinname = (s: Stein) => (s.art ? `${s.art} ${s.farbe}` : `${s.farbe === "hell" ? "heller" : "dunkler"} Stein`);

/** Macht ein Stück der Zeichnung zu einem Knopf, auch für die Tastatur. */
const knopf = (name: string, tue: () => void) => ({
  role: "button", tabIndex: 0, "aria-label": name, onClick: tue,
  onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tue(); } },
});

function Tippfeld({ art, ort, name, tippe }: { art: Brettart; ort: string; name: string; tippe: (ort: string) => void }) {
  const brett = brettVon(art);
  const { x, y } = brett.punkte.get(ort)!;
  if (art === "zabel") return <rect className="tippfeld" {...knopf(name, () => tippe(ort))} x={x - ZABEL.haus / 2} y={y > brett.hoehe / 2 ? brett.hoehe / 2 + 3 : 0} width={ZABEL.haus} height={brett.hoehe / 2 - 3} />;
  return <circle className="tippfeld" {...knopf(name, () => tippe(ort))} cx={x} cy={y} r={brett.stein + 2.5} />;
}

/** Ein goldener Punkt auf einem freien Platz, ein Ring um einen Stein. */
function Marke({ art, ort, belegt }: { art: Brettart; ort: string; belegt: boolean }) {
  const brett = brettVon(art);
  const { x, y } = brett.punkte.get(ort)!;
  const r = brett.stein;
  if (art === "zabel") {
    const unten = y > brett.hoehe / 2;
    return <circle className="marke" cx={x} cy={y + (unten ? -1 : 1) * (10 * r + 7)} r={3.4} />;
  }
  return belegt ? <circle className="marke ring" cx={x} cy={y} r={r + 1.4} /> : <circle className="marke" cx={x} cy={y} r={r * 0.42} />;
}

/** Das leere Brett mit Linien, Häusern oder Feldern. */
export function Brettgrund({ art, boden }: { art: Brettart; boden?: readonly Bodenzeichen[] }) {
  const brett = brettVon(art);
  if (istFlaeche(art)) return <Boden art={art} {...brett} zeichen={boden ?? []} />;
  return (
    <g className="grund">
      <rect className="holz" width={brett.breite} height={brett.hoehe} rx={5} />
      {art === "schach" && <Schachfelder />}
      {art === "zabel" && <Haeuser />}
      {brett.linien.map((l, i) => <line key={i} x1={l[0]} y1={l[1]} x2={l[2]} y2={l[3]} />)}
      {art !== "schach" && art !== "zabel" && [...brett.punkte].map(([ort, p]) => <circle key={ort} className="punkt" cx={p.x} cy={p.y} r={2.2} />)}
    </g>
  );
}

function Schachfelder() {
  const brett = brettVon("schach");
  const felder = [...brett.punkte];
  const seite = felder[8][1].x - felder[0][1].x;
  const dunkel = ([ort]: (typeof felder)[number]) => { const [s, r] = spalteReihe(ort); return (s + r) % 2 === 0; };
  const unten = felder[0][1].y + seite / 2;
  return (
    <>
      <rect className="hellfeld" x={felder[0][1].x - seite / 2} y={unten - 8 * seite} width={8 * seite} height={8 * seite} />
      {felder.filter(dunkel).map(([ort, p]) => <rect key={ort} className="dunkelfeld rot" x={p.x - seite / 2} y={p.y - seite / 2} width={seite} height={seite} />)}
      {felder.filter(([ort]) => ort.endsWith("1")).map(([ort, p]) => <text key={ort} x={p.x} y={brett.hoehe - 2.6}>{ort[0]}</text>)}
      {felder.filter(([ort]) => ort.startsWith("a")).map(([ort, p]) => <text key={`z${ort}`} x={4.5} y={p.y + 1.6}>{ort[1]}</text>)}
    </>
  );
}

function Haeuser() {
  const brett = brettVon("zabel");
  return (
    <>
      <rect className="steg" x={(brett.breite - ZABEL.steg) / 2} width={ZABEL.steg} height={brett.hoehe} />
      {[...brett.punkte].map(([haus, p]) => (
        <g key={haus}>
          <polygon className={Number(haus) % 2 ? "dunkelfeld" : "hellfeld"} points={dreieck(Number(haus))} />
          <text x={p.x} y={p.y > brett.hoehe / 2 ? brett.hoehe - 3.4 : 7.4}>{haus}</text>
        </g>
      ))}
    </>
  );
}

/** Ein runder Stein oder eine Schachfigur, um den Nullpunkt gezeichnet. */
export function Steinbild({ stein, radius, hase = false }: { stein: Pick<Stein, "farbe" | "art" | "sache">; radius: number; hase?: boolean }) {
  if (stein.art) return <Figurbild art={stein.art} />;
  if (stein.sache) return <Sachbild sache={stein.sache} />;
  return (
    <>
      <circle className="schatten" r={radius} cy={0.9} />
      <circle className="scheibe" r={radius} />
      <circle className="rille" r={radius * 0.68} />
      {hase && <path className="hase" d="M-2.6-1.4C-4.6-6.4-3.4-9-2.2-8.8S-.6-5.4-.5-2.9h1C.6-5.4 1-8.6 2.2-8.8S4.6-6.4 2.6-1.4C4.4-.2 5 1.5 5 3.1 5 5.9 2.8 7.4 0 7.4S-5 5.9-5 3.1C-5 1.5-4.4-.2-2.6-1.4Z" />}
    </>
  );
}

/** Die schlichten Formen der Zeit: Knopf beim König, zwei Buckel beim Alten, einer beim Ritter, zwei Hörner beim Roch. */
const FORM: Record<Figurenart, { koerper: string; kugeln: [number, number, number][]; zier: [number, number][] }> = {
  "König": { koerper: "M-6.2 8.4-5.2-1.4Q-5-6 0-6T5.2-1.4L6.2 8.4Z", kugeln: [[0, -7.5, 1.7]], zier: [[0.4, 5.3], [2.8, 5.5]] },
  "Königin": { koerper: "M-5.6 8.4-4.7 1.6Q-4.5-2.7 0-2.7T4.7 1.6L5.6 8.4Z", kugeln: [[0, -4.2, 1.5]], zier: [[3, 4.8], [5, 5.1]] },
  Alter: { koerper: "M-5.2 8.4-4.6.4Q-4.3-2.6-2-2.8H2Q4.3-2.6 4.6.4L5.2 8.4Z", kugeln: [[-2.9, -3.7, 1.9], [2.9, -3.7, 1.9]], zier: [[3.6, 4.8]] },
  Ritter: { koerper: "M-4.8 8.4-4.2-.6Q-4-5 .6-5.4L5.9-4.2 6.2-2 3.5-.4 4.8 8.4Z", kugeln: [], zier: [[3.6, 4.4]] },
  Roch: { koerper: "M-5.2 8.4-4.3 1-6.4-5.2-4.4-6.4 0-1.6 4.4-6.4 6.4-5.2 4.3 1 5.2 8.4Z", kugeln: [], zier: [[3.8, 4.6]] },
  Vende: { koerper: "M-3.7 8.4-2.5 1.2H2.5L3.7 8.4Z", kugeln: [[0, -0.9, 2.8]], zier: [] },
};

/** Eine Schachfigur von vorn. */
export function Figurbild({ art }: { art: Figurenart }) {
  const { koerper, kugeln, zier } = FORM[art];
  return (
    <g className="figurbild">
      <ellipse className="schatten" cy={8.6} rx={6.6} ry={1.5} />
      {kugeln.map(([x, y, r], i) => <circle key={i} className="scheibe" cx={x} cy={y} r={r} />)}
      <path className="scheibe" d={koerper} />
      {zier.map(([y, halb]) => <line key={y} x1={-halb} x2={halb} y1={y} y2={y} />)}
    </g>
  );
}
