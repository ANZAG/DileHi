import type { Bodenzeichen } from "@/lib/spiele/anleitung";
import type { Sache } from "@/lib/spiele/typen";

/** Eine Wiese oder ein Tisch, darauf Linien, Ringe und Gruben. */
export function Boden({ art, breite, hoehe, zeichen }: { art: "platz" | "tisch"; breite: number; hoehe: number; zeichen: readonly Bodenzeichen[] }) {
  return (
    <g className="grund">
      <rect className={art === "platz" ? "wiese" : "holz"} width={breite} height={hoehe} rx={5} />
      {zeichen.map((z, i) => {
        if (z.art === "linie") return <line key={i} className="kreide" x1={z.von[0]} y1={z.von[1]} x2={z.bis[0]} y2={z.bis[1]} />;
        const [x, y] = z.mitte;
        return z.art === "wort" ? <text key={i} className="wort" x={x} y={y}>{z.text}</text> : <circle key={i} className={z.art === "ring" ? "kreide" : z.art} cx={x} cy={y} r={z.radius} />;
      })}
    </g>
  );
}

const GESICHT = "#f0cda6";
const HAAR = "#6b4a2f";
const HOLZ = "#c79a63";
const KNOCHEN = "#f8f1de";

const Schatten = ({ breite, tief = 0 }: { breite: number; tief?: number }) => <ellipse className="schatten" cy={tief} rx={breite} ry={breite * 0.3} />;

/** Jemand im knielangen Rock, von vorn; die Farbe des Rocks sagt, zu wem er gehört. */
function Leib({ augenbinde = false }: { augenbinde?: boolean }) {
  return (
    <>
      <Schatten breite={6} tief={10} />
      <path d="M-2.6 4V9.6M2.6 4V9.6" stroke={HAAR} strokeWidth={2.2} strokeLinecap="round" />
      <path className="scheibe" d="M-3.4-4.6Q0-6 3.4-4.6L7 1.4 5.2 2.8 3.9 1 5.4 6.4H-5.4L-3.9 1-5.2 2.8-7 1.4Z" />
      <circle cy={-9} r={4} fill={GESICHT} stroke={HAAR} strokeWidth={0.4} />
      <path d="M-4.1-8.4A4.1 4.1 0 0 1 4.1-8.4Q2.6-11 0-11T-4.1-8.4Z" fill={HAAR} />
      {augenbinde && <rect x={-4.3} y={-9.9} width={8.6} height={2.2} rx={0.6} fill="#fff" stroke="#8d6b45" strokeWidth={0.4} />}
    </>
  );
}

const Baelle = ({ farbe, rand, r }: { farbe: string; rand: string; r: number }) => (
  <>
    <Schatten breite={r} tief={r * 0.85} />
    <circle r={r} fill={farbe} stroke={rand} strokeWidth={0.5} />
    <circle cx={-r * 0.3} cy={-r * 0.35} r={r * 0.28} fill="#fff" opacity={0.5} />
  </>
);

const Vogel = ({ leib, kamm }: { leib: string; kamm: string }) => (
  <>
    <path d="M-7-5Q-8 2-2.5 3.5Q3 4.6 5-1.5Q5.4-4.4 3.8-6Q1.6-7 1-4.4Q.4-1.6-3-2.2Q-4.6-6.4-7-5Z" fill={leib} stroke="#5a3a1e" strokeWidth={0.5} />
    <path d="M2-6.4Q2-8.6 3.4-7.6 4.6-8.8 5-6.4Z" fill={kamm} />
    <path d="M5.2-4.6 7.2-3.8 5.2-3.2Z" fill="#d9a13a" />
  </>
);

const Halmbild = ({ lang }: { lang: number }) => <path d={`M0 ${lang / 2}V${-lang / 2}M0 ${-lang / 2}l-1.6-4M0 ${-lang / 2}l1.6-4M0 ${-lang / 2}v-5`} stroke="#d1a63f" strokeWidth={1.3} strokeLinecap="round" fill="none" />;

const BILD: Record<Sache, React.ReactNode> = {
  Mensch: <Leib />,
  Kind: <g transform="translate(0 2.6) scale(.74)"><Leib /></g>,
  Blinder: <Leib augenbinde />,
  Reiter: (
    <>
      <Leib />
      <path d="M-2 10.5 8-3" stroke={HOLZ} strokeWidth={1.4} strokeLinecap="round" />
      <path d="M6-1 7.4-6.6 9.4-8.2 10-6.4 13.4-3.4 12.4-1.8 9.4-3 8.6.4Z" fill={HOLZ} stroke="#5a3a1e" strokeWidth={0.5} strokeLinejoin="round" />
      <path d="M-9.6-3H-3.8V1Q-4 4.4-6.7 5.6-9.4 4.4-9.6 1Z" fill="#ffc124" stroke="#5a3a1e" strokeWidth={0.5} />
    </>
  ),
  Kugel: <><Schatten breite={4.4} tief={3.6} /><circle className="scheibe" r={4.4} /><circle className="rille" r={2.2} /></>,
  Ziel: <Baelle farbe="#c4473a" rand="#7d2a20" r={3.6} />,
  Kegel: <><Schatten breite={3.4} tief={6} /><path d="M-3 6Q-3.2-1-1.2-3.4-2-4.4-2-5.6A2 2 0 0 1 2-5.6Q2-4.4 1.2-3.4 3.2-1 3 6Z" fill={HOLZ} stroke="#6a4a2d" strokeWidth={0.5} /></>,
  Ball: <><Baelle farbe="#b9824f" rand="#6a4020" r={4} /><path d="M-3.6-1.6Q0 1.4 3.6-1.6M0-4Q-1.6 0 0 4" stroke="#6a4020" strokeWidth={0.5} fill="none" /></>,
  Feldstein: <><Schatten breite={5} tief={3.4} /><path d="M-5 1.4-3.4-3 1.4-4 5-1 4 3-2 3.8Z" fill="#a9a49a" stroke="#6d6a63" strokeWidth={0.5} strokeLinejoin="round" /></>,
  "Münze": <><circle r={2.7} fill="#cfcfc8" stroke="#7c7c76" strokeWidth={0.5} /><path d="M-1.4 0H1.4M0-1.4V1.4" stroke="#7c7c76" strokeWidth={0.5} /></>,
  Ei: <><Schatten breite={4} tief={5} /><path className="scheibe" d="M0-6.4C3-6.4 5-1.6 5 1.4A5 5 0 0 1-5 1.4C-5-1.6-3-6.4 0-6.4Z" /></>,
  Hahn: <><path d="M0 14V3" stroke={HOLZ} strokeWidth={1.6} /><g transform="scale(1.25)"><Vogel leib="#a65a2e" kamm="#c4473a" /><path d="M-6.6-4.6Q-11-8-10-1Q-8 1-6-1Z" fill="#3c4a3a" /></g></>,
  Huhn: <><Schatten breite={5} tief={6.4} /><path d="M-1 3V6.4M1.4 3V6.4" stroke="#d9a13a" strokeWidth={0.8} /><Vogel leib="#f2e3c6" kamm="#c4473a" /></>,
  Hirsch: <><Schatten breite={7} tief={8} /><path d="M-7-1.4H2.4L4.6-6 8-5.2 7.4-3.4 5.2-2.6 4.4 1.8V8H3V2.6H-4.6V8H-6V2Z" fill="#a9713f" stroke="#5a3a1e" strokeWidth={0.5} strokeLinejoin="round" /><path d="M5-6Q3-9 4-12M4.2-9 6.6-11.4M6.2-5.8Q7.4-8.4 9.4-10" stroke="#5a3a1e" strokeWidth={0.8} fill="none" strokeLinecap="round" /></>,
  Hase: <><Schatten breite={5} tief={4.4} /><path d="M-5.4 1Q-5-3.4-.6-3.2 2-3 2.6-4.6L1-9.4 2.6-9.6 4-5.4 5.2-9 6.6-8.4 5.6-4Q7.2-2.6 6-1 4 .6 4 4.2H-4Q-5.6 3.6-5.4 1Z" fill="#b49a78" stroke="#5a3a1e" strokeWidth={0.5} strokeLinejoin="round" /></>,
  Fisch: <><path d="M-6 0Q0-5 5 0L8.4-3.4V3.4L5 0Q0 5-6 0Z" fill="#9fb3b8" stroke="#4e6269" strokeWidth={0.5} strokeLinejoin="round" /><circle cx={-3.4} cy={-0.6} r={0.6} fill="#22302f" /><circle cx={-7} r={1.5} fill="none" stroke="#6a4a2d" strokeWidth={0.7} /></>,
  Halm: <Halmbild lang={16} />,
  Langhalm: <Halmbild lang={30} />,
  Ringlein: <><circle r={4} className="reif" /><circle r={4} className="reif innen" /></>,
  "Knöchel": <><Schatten breite={5} tief={3} /><path d="M-5-1.4Q-5-3.6-2.8-3-.6-1.8 1.4-3 4.8-4.2 5-.8 5.2 2 3 2.6.6 1.6-1.6 2.8-5.2 3.4-5-1.4Z" fill={KNOCHEN} stroke="#a08c64" strokeWidth={0.6} /></>,
  Kreisel: <><Schatten breite={4} tief={7} /><path d="M-5-4.6Q0-6.4 5-4.6 4.4 1.6 0 7-4.4 1.6-5-4.6Z" fill={HOLZ} stroke="#6a4a2d" strokeWidth={0.6} strokeLinejoin="round" /><path d="M-4.6-2.4Q0-.8 4.6-2.4" stroke="#c4473a" strokeWidth={1.2} fill="none" /></>,
  Bohne: <path d="M-2.8-.6Q-2.6-2.4-.6-2 .6-1.6 1.8-2.2 3.6-1.8 2.8.8 1.4 3-1 2.2-3 1.4-2.8-.6Z" fill="#8a5a34" stroke="#4f2f16" strokeWidth={0.4} />,
  Schnurritter: <><Schatten breite={4.4} tief={8.4} /><path className="scheibe" d="M-3.4-3.4H3.4L4.4 8H-4.4Z" /><path d="M-2.8-9.4H2.8V-3.6H-2.8Z" fill="#b9bdbd" stroke="#4e5454" strokeWidth={0.5} /><path d="M-1.8-7H1.8" stroke="#22302f" strokeWidth={0.8} /><path d="M3.4-1.6 9.6-7.4" stroke="#9a9d9d" strokeWidth={1.3} strokeLinecap="round" /></>,
  Faust: <><Schatten breite={7} tief={8} /><path d="M-7-2.4Q-7-6 -4-6H4.4Q7.4-6 7.4-2.4V3Q7.4 8 2 8H-2.6Q-7 8-7 3Z" fill={GESICHT} stroke="#8a6042" strokeWidth={0.6} /><path d="M-3.4-6V-1M0-6V-.6M3.6-6V-1M-7 1.4Q-2 3.4 2.4.6" stroke="#8a6042" strokeWidth={0.6} fill="none" /></>,
  Korb: <><Schatten breite={6} tief={6} /><path d="M-6-2H6L4.6 6H-4.6Z" fill={HOLZ} stroke="#6a4a2d" strokeWidth={0.6} /><path d="M-5 .6H5M-4.8 3.2H4.8M-5-2Q0-12 5-2" stroke="#6a4a2d" strokeWidth={0.6} fill="none" /></>,
  Kranz: <><circle r={4.6} fill="none" stroke="#6f8a4a" strokeWidth={2.2} /><circle cx={-3.2} cy={-3.2} r={1.1} fill="#c4473a" /><circle cx={3.4} cy={-3} r={1.1} fill="#ffc124" /><circle cy={4.6} r={1.1} fill="#fff" /></>,
  Horn: <path d="M-8-5Q-5 4 6 3.4L7.4 7.2Q-7 8.4-9.4-4.4Z" fill="#e8dcc0" stroke="#6a4a2d" strokeWidth={0.6} strokeLinejoin="round" />,
  Fiedel: <g transform="rotate(35)"><ellipse rx={4} ry={6} fill={HOLZ} stroke="#6a4a2d" strokeWidth={0.6} /><path d="M0-13V5" stroke="#6a4a2d" strokeWidth={1.6} /><path d="M-9 1 8-3" stroke="#3a2a1a" strokeWidth={0.7} /></g>,
};

/** Ein Mensch, ein Tier oder ein Ding auf einer freien Fläche, um den Nullpunkt gezeichnet. */
/** Kleine Dinge sind größer gezeichnet, als sie neben den Leuten wären, sonst sieht man sie am Handy nicht. */
const GROESSE = { leute: 1.2, dinge: 1.45 };
const LEUTE: readonly Sache[] = ["Mensch", "Kind", "Blinder", "Reiter"];

export const Sachbild = ({ sache }: { sache: Sache }) => (
  <g className="sache" transform={`scale(${LEUTE.includes(sache) ? GROESSE.leute : GROESSE.dinge})`}>{BILD[sache]}</g>
);
