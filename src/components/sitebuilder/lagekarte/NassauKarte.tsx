import { useId } from "react";
import { useSprache } from "@/hooks/useSprache";
import { cn } from "@/lib/utils";
import { KARTEN } from "./kartendaten";

/** Die drei Zeitpunkte, zwischen denen die Karte umschaltet. */
export type Zeitpunkt = "1300" | "1815" | "1916";

type Ansicht = keyof typeof KARTEN;
type Punkt = readonly [number, number];

interface Props {
  /** „uebersicht“ zeigt Mitteleuropa, „ausschnitt“ das Gebiet zwischen Rhein, Main und Lahn. */
  ansicht: Ansicht;
  zeit: Zeitpunkt;
  /** Füllt die umgebende Fläche ganz aus und schneidet dafür am Rand ab, statt Ränder zu lassen. */
  fuellen?: boolean;
  className?: string;
}

/** Blendet eine Zeitebene weich ein und aus, statt sie hart zu tauschen. */
function Ebene({ sichtbar, children }: { sichtbar: boolean; children: React.ReactNode }) {
  return (
    <g
      className={cn("transition-opacity duration-500 motion-reduce:transition-none", sichtbar ? "opacity-100" : "opacity-0")}
      aria-hidden={!sichtbar}
    >
      {children}
    </g>
  );
}

function Ort({ an, name, rechts = true, betont = false }: { an: Punkt; name: string; rechts?: boolean; betont?: boolean }) {
  const [x, y] = an;
  const textX = rechts ? x + 9 : x - 9;
  // Lange Namen tragen einen Zeilenumbruch, weil die Detailkarte ihre Fläche
  // füllt und seitlich beschnitten wird; die Zeilen stehen mittig zum Punkt.
  const zeilen = name.split("\n");
  return (
    <g>
      <circle cx={x} cy={y} r={betont ? 4 : 3.5} className={betont ? "fill-red-800 stroke-card" : "fill-foreground/70 stroke-card"} strokeWidth={1.5} />
      <text
        x={textX}
        y={y + 5 - (zeilen.length - 1) * 8}
        textAnchor={rechts ? "start" : "end"}
        className="fill-foreground text-[14px] font-medium [paint-order:stroke] [stroke-linejoin:round]"
        stroke="hsl(var(--card))"
        strokeWidth={3}
      >
        {zeilen.map((zeile, i) => (
          <tspan key={i} x={textX} dy={i === 0 ? 0 : 16}>{zeile}</tspan>
        ))}
      </text>
    </g>
  );
}

/**
 * Lagekarte Nassaus zu den drei Darstellungszeiten: Nassau in Rot (um 1300 der walramische
 * Besitz voll, der mit der ottonischen Linie geteilte schraffiert), das heutige Hessen als
 * gestrichelter Schatten, der jeweilige Rahmen (Reich um 1300, Deutsches Reich
 * 1914) hell getönt. Alle drei Zeitebenen liegen übereinander und werden nur
 * ein- und ausgeblendet, damit der Wechsel ruhig bleibt.
 */
export function NassauKarte({ ansicht, zeit, fuellen = false, className }: Props) {
  const k = KARTEN[ansicht];
  const uebersicht = ansicht === "uebersicht";
  const o = k.orte;
  const strich = uebersicht ? 0.6 : 0.8;
  const schraffur = `schraffur-${useId().replace(/:/g, "")}`;
  const { t } = useSprache();
  const name = t.lagekarte.orte;

  return (
    <svg
      viewBox={`0 0 ${k.breite} ${k.hoehe}`}
      role="img"
      aria-label={t.lagekarte[zeit][ansicht]}
      preserveAspectRatio={fuellen ? "xMidYMid slice" : "xMidYMid meet"}
      className={cn(
        "block overflow-hidden",
        fuellen ? "h-full w-full" : "h-auto w-full rounded-sm border border-foreground/15",
        className,
      )}
    >
      <defs>
        <pattern id={schraffur} width={uebersicht ? 2 : 4} height={uebersicht ? 2 : 4} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width={uebersicht ? 2 : 4} height={uebersicht ? 2 : 4} className="fill-card" />
          <rect width={uebersicht ? 1 : 2} height={uebersicht ? 2 : 4} className="fill-red-800/85" />
        </pattern>
      </defs>
      <rect width={k.breite} height={k.hoehe} className="fill-sky-100/70 dark:fill-sky-950/40" />
      <path d={k.land} className="fill-card" />

      <Ebene sichtbar={zeit === "1300"}>
        <path d={k.z1300.rahmen} className="fill-primary/15 stroke-primary/60" strokeWidth={strich * 1.4} />
      </Ebene>
      <Ebene sichtbar={zeit === "1815"}>
        <path d={k.z1815.grenzen} className="fill-none stroke-foreground/25" strokeWidth={strich} />
      </Ebene>
      <Ebene sichtbar={zeit === "1916"}>
        <path d={k.z1916.rahmen} className="fill-primary/15 stroke-primary/60" strokeWidth={strich * 1.4} />
        <path d={k.z1916.grenzen} className="fill-none stroke-foreground/25" strokeWidth={strich} />
        <path d={k.z1916.provinzen} className="fill-none stroke-foreground/20" strokeWidth={strich * 0.8} />
      </Ebene>

      <path d={k.seen} className="fill-sky-100 dark:fill-sky-950/60" />
      <path d={k.fluesse} className="fill-none stroke-sky-500/60" strokeWidth={uebersicht ? 0.7 : 1.4} strokeLinejoin="round" strokeLinecap="round" />

      <Ebene sichtbar={zeit === "1300"}>
        <path d={k.z1300.gemeinsam} fill={`url(#${schraffur})`} className="stroke-red-900" strokeWidth={strich} />
        <path d={k.z1300.walramisch} className="fill-red-800/85 stroke-red-900" strokeWidth={strich} />
      </Ebene>
      <Ebene sichtbar={zeit === "1815"}>
        <path d={k.z1815.nassau} className="fill-red-800/85 stroke-red-900" strokeWidth={strich} />
      </Ebene>
      <Ebene sichtbar={zeit === "1916"}>
        <path d={k.z1916.nassau} className="fill-red-800/85 stroke-red-900" strokeWidth={strich} />
      </Ebene>

      <path d={k.hessen} className="fill-foreground/[0.06] stroke-foreground/60" strokeWidth={uebersicht ? 0.8 : 1.2} strokeDasharray={uebersicht ? "2 2" : "4 3"} />

      {uebersicht ? (
        <>
          <path d={k.ausschnittRahmen} className="fill-none stroke-foreground/70" strokeWidth={0.8} />
        </>
      ) : (
        <>
          <Ebene sichtbar={zeit === "1300"}>
            <Ort an={o.nassau} name={name.burgNassau} rechts={false} betont />
            {/* Links beschriftet, damit das kleine Weilburger Gebiet rechts des Punkts sichtbar bleibt. */}
            <Ort an={o.weilburg} name="Weilburg" rechts={false} betont />
            <Ort an={o.idstein} name="Idstein" betont />
            <Ort an={o.wiesbaden} name="Wiesbaden" rechts={false} betont />
            <Ort an={o.goellheim} name={name.goellheim} />
          </Ebene>
          <Ebene sichtbar={zeit === "1815"}>
            <Ort an={o.wiesbaden} name="Wiesbaden" rechts={false} betont />
            <Ort an={o.frankfurt} name={name.frankfurt} />
            <Ort an={o.koblenz} name={name.koblenz} rechts={false} />
          </Ebene>
          <Ebene sichtbar={zeit === "1916"}>
            <Ort an={o.wiesbaden} name="Wiesbaden" rechts={false} betont />
            <Ort an={o.kassel} name={name.kassel} betont />
            <Ort an={o.koblenz} name={name.koblenz} rechts={false} />
          </Ebene>
        </>
      )}
    </svg>
  );
}
