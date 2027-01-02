import { useMemo } from "react";
import { BRETTSPIELE, istBrettspiel } from "@/lib/spiele";
import type { Bodenzeichen } from "@/lib/spiele/anleitung";
import { OHNE_GEDRAENGE, ZABEL, brettVon, istFlaeche, istHausbrett, type Brettart } from "@/lib/spiele/bretter";
import { schachziele } from "@/lib/spiele/gangarten";
import { ablagehoehe, hatRand, istZuSehen, liegtDaneben, steinlagen } from "@/lib/spiele/lage";
import { NAME, ZIEL, aufBrett, type Farbe, type Stein } from "@/lib/spiele/typen";
import { Brettgrund } from "./Brettgrund";
import { Figurbild } from "./Figuren";
import { Sachbild } from "./Platz";

export interface Brettprops {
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
export const istHasenjagd = (regeln?: string) => !!regeln?.startsWith("hasenjagd");

/** Ein Spielbrett mit seinen Steinen, in Millimetern gezeichnet; Steine gleiten an ihren neuen Ort. */
export function Brett({ art, steine, regeln, boden, ablage = false, zeige = [], blass = [], gang, pfeile = [], gewaehlt, tippbar, tippe, beschreibung }: Brettprops) {
  const brett = brettVon(art);
  const frei = istFlaeche(art);
  const rand = ablage && hatRand(art) ? ablagehoehe(art) : 0;
  const lagen = useMemo(() => steinlagen(art, steine, regeln === "doblet"), [art, steine, regeln]);
  // Jeder Stein behält seinen Platz in der Zeichnung, sonst gleitet er nicht, sondern springt.
  const geordnet = useMemo(() => steine.filter((s) => istZuSehen(art, s)).sort((a, b) => a.id.localeCompare(b.id, "de", { numeric: true })), [art, steine]);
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
      {tippe && seitenfarbe && rand > 0 && (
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

const steinname = (s: Stein) => (s.art ? `${s.art}, ${NAME[s.farbe]}` : `Stein, ${NAME[s.farbe]}`);

/** Macht ein Stück der Zeichnung zu einem Knopf, auch für die Tastatur. */
const knopf = (name: string, tue: () => void) => ({
  role: "button", tabIndex: 0, "aria-label": name, onClick: tue,
  onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tue(); } },
});

/** Wie breit sich ein Haus antippen lässt. */
const hausbreite = (art: Brettart, stein: number) => (art === "zabel" || art === "zabel-28" ? ZABEL.haus : 2 * stein + 2);

function Tippfeld({ art, ort, name, tippe }: { art: Brettart; ort: string; name: string; tippe: (ort: string) => void }) {
  const { punkte, stein } = brettVon(art);
  const { x, y, innen } = punkte.get(ort)!;
  const was = { className: "tippfeld", ...knopf(name, () => tippe(ort)) };
  if (!innen || !istHausbrett(art)) return <circle {...was} cx={x} cy={y} r={stein + 2.5} />;
  const breite = hausbreite(art, stein);
  return <rect {...was} transform={`translate(${x} ${y}) rotate(${(Math.atan2(-innen[0], innen[1]) * 180) / Math.PI})`} x={-breite / 2} y={-6} width={breite} height={2 * stein * OHNE_GEDRAENGE[art] + 10} />;
}

/** Ein goldener Punkt auf einem freien Platz, ein Ring um einen Stein. */
function Marke({ art, ort, belegt }: { art: Brettart; ort: string; belegt: boolean }) {
  const { punkte, stein: r } = brettVon(art);
  const { x, y, innen } = punkte.get(ort)!;
  if (innen && istHausbrett(art)) {
    const weit = 2 * r * OHNE_GEDRAENGE[art] + 5;
    return <circle className="marke" cx={x + innen[0] * weit} cy={y + innen[1] * weit} r={3.4} />;
  }
  return belegt ? <circle className="marke ring" cx={x} cy={y} r={r + 1.4} /> : <circle className="marke" cx={x} cy={y} r={r * 0.42} />;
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
