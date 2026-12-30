import { useId, useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Auswahl } from "@/components/ui/auswahl";
import { KartenLink, StufeAbzeichen } from "@/components/bibliothek/Bausteine";
import {
  EINHEITEN, fussText, inZentimeter, istMetrisch, laengeText, mengeLesen, zahlText,
  type Einheit, type Laengenmass, type Rechner,
} from "@/lib/laengenmasse";
import { rechnerLesen } from "@/lib/laengenmasseLesen";

/** Rechnet alte Längenmaße um und vergleicht dieselbe Länge an allen Orten des Blocks. */
export default function Laengenrechner({ block }: { block: string }) {
  const { rechner } = useMemo(() => rechnerLesen(block), [block]);
  if (!rechner) return <p className="text-sm text-muted-foreground">Der Längenrechner lässt sich nicht anzeigen. Die Angaben auf dieser Seite sind unvollständig.</p>;
  return <Rechenfeld key={block} {...rechner} />;
}

const EINHEIT_WAHL = Object.entries(EINHEITEN).map(([wert, e]) => ({ wert, label: e.label }));

function Rechenfeld({ masse, auswahl, menge, einheit: anfang, vorbehalt }: Rechner) {
  const id = useId();
  const [eingabe, setEingabe] = useState(zahlText(menge).replace(/\./g, ""));
  const [einheit, setEinheit] = useState<Einheit>(anfang);
  const [ort, setOrt] = useState(auswahl);
  const mass = masse.find((m) => m.ort === ort) ?? masse[0];
  const zahl = mengeLesen(eingabe);
  const cm = zahl === null ? null : inZentimeter(zahl, einheit, mass);
  const ergebnis = (laenge: number, m: Laengenmass) => (istMetrisch(einheit) ? fussText(laenge, m) : laengeText(laenge));

  return (
    <div className="not-prose my-5 space-y-5">
      <div className="grid grid-cols-[5rem_minmax(0,1fr)] gap-3 sm:grid-cols-[6rem_minmax(0,1fr)_minmax(0,1.4fr)]">
        <div className="space-y-1">
          <Label htmlFor={`${id}-menge`}>Anzahl</Label>
          <Input id={`${id}-menge`} inputMode="decimal" autoComplete="off" value={eingabe}
            aria-invalid={zahl === null} onChange={(e) => setEingabe(e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`${id}-einheit`}>Einheit</Label>
          <Auswahl id={`${id}-einheit`} wert={einheit} onWechsel={(w) => setEinheit(w as Einheit)} optionen={EINHEIT_WAHL} className="h-10" />
        </div>
        <div className="col-span-2 space-y-1 sm:col-span-1">
          <Label htmlFor={`${id}-ort`}>Maß aus</Label>
          <Auswahl id={`${id}-ort`} wert={mass.ort} onWechsel={setOrt} className="h-10"
            optionen={masse.map((m) => ({ wert: m.ort, label: m.ort }))} />
        </div>
      </div>

      <div className="flex items-end justify-between gap-6">
        <div aria-live="polite" className="min-w-0">
          {zahl === null ? (
            <p className="text-sm">Gib eine Zahl über null ein, zum Beispiel 12 oder 3,5.</p>
          ) : cm === null ? (
            <p className="text-sm">Für {mass.ort} haben wir keine Elle. Wähle einen anderen Ort.</p>
          ) : (
            <>
              <p className="font-serif text-4xl font-bold leading-tight tabular-nums">{ergebnis(cm, mass)}</p>
              {vorbehalt && <p className="mt-1 font-semibold">{vorbehalt}</p>}
              <p className="mt-1 text-sm text-muted-foreground">{mass.ort}: {mass.zeit}</p>
            </>
          )}
        </div>
        {cm !== null && cm >= 20 && cm <= 1200 && <Groessenvergleich cm={cm} fuss={mass.fuss} />}
      </div>

      {zahl !== null && (
        <Vergleich masse={masse} gewaehlt={mass} zahl={zahl} einheit={einheit} ergebnis={ergebnis} />
      )}
    </div>
  );
}

const PERSON_CM = 170;

/** Die Länge als Latte mit Fußteilung neben einer Person im selben Maßstab. */
function Groessenvergleich({ cm, fuss }: { cm: number; fuss: number }) {
  const hoehe = Math.max(cm, PERSON_CM);
  const breite = 150;
  const latte = hoehe / 45;
  const striche = Array.from({ length: Math.ceil(cm / fuss) - 1 }, (_, i) => (i + 1) * fuss).filter((y) => cm - y > 1);
  return (
    <svg viewBox={`0 0 ${breite} ${hoehe}`} className="h-44 w-auto max-w-[45%] shrink-0" role="img"
      aria-label={`${laengeText(cm)} neben einer Person von ${laengeText(PERSON_CM)}`}>
      <g className="fill-muted-foreground" transform={`translate(35 ${hoehe - PERSON_CM})`}>
        <circle cx="0" cy="13" r="13" />
        <path d="M-20 32q20-9 40 0l5 62h-8l-3-40v116h-12v-68h-4v68h-12v-116l-3 40h-8z" />
      </g>
      <rect x="95" y={hoehe - cm} width={latte} height={cm} className="fill-primary" />
      {striche.map((y) => (
        <rect key={y} x="95" y={hoehe - y} width={latte} height={hoehe / 250} className="fill-background" />
      ))}
    </svg>
  );
}

function Vergleich({ masse, gewaehlt, zahl, einheit, ergebnis }: {
  masse: Laengenmass[];
  gewaehlt: Laengenmass;
  zahl: number;
  einheit: Einheit;
  ergebnis: (cm: number, m: Laengenmass) => string;
}) {
  const zeilen = masse
    .map((m) => ({ m, cm: inZentimeter(zahl, einheit, m) }))
    .filter((z): z is { m: Laengenmass; cm: number } => z.cm !== null)
    .sort((a, b) => a.cm - b.cm || b.m.fuss - a.m.fuss);
  const name = zahl === 1 ? EINHEITEN[einheit].einzahl : EINHEITEN[einheit].mehrzahl;
  return (
    <table className="w-full text-sm">
      <caption className="pb-2 text-left font-semibold">{zahlText(zahl)} {name} an verschiedenen Orten</caption>
      <thead className="sr-only">
        <tr><th scope="col">Ort und Zeit</th><th scope="col">Länge</th><th scope="col">Stufe</th></tr>
      </thead>
      <tbody>
        {zeilen.map(({ m, cm }) => (
          <tr key={m.ort} className={`border-t align-top ${m === gewaehlt ? "bg-muted/60" : ""}`}>
            <th scope="row" className="px-2 py-2 text-left font-normal">
              <span className={m === gewaehlt ? "font-semibold" : ""}>{m.ort}</span>
              <span className="block text-xs text-muted-foreground">{[m.gebiet, m.zeit].filter(Boolean).join(", ")}</span>
              <span className="block text-xs text-muted-foreground">
                {m.quelle}{m.karten.map((k) => <span key={k}> <KartenLink id={k} /></span>)}
              </span>
            </th>
            <td className="whitespace-nowrap px-2 py-2 text-right font-semibold tabular-nums">{ergebnis(cm, m)}</td>
            <td className="w-8 py-2 pr-2 text-right"><StufeAbzeichen stufe={m.stufe} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
