import { useEffect, useRef, useState } from "react";
import { Text } from "@/components/bibliothek/Bausteine";
import { useBilder } from "@/hooks/useBibliothek";
import type { Kapitelblock } from "@/lib/bibliothekKapitel";
import { gleitend } from "@/neu/hooks/useNaehe";
import { Textbild, useBildpfad } from "./Textbild";

/** Ein Bild mit Nummern und daneben, was an jeder Stelle zu sehen ist. */
export function Stellenbild({ block: { bild, stellen }, nummern }: { block: Extract<Kapitelblock, { art: "stellen" }>; nummern: ReadonlyMap<string, number> }) {
  const [gewaehlt, setGewaehlt] = useState<number | null>(null);
  const { data: verzeichnis } = useBilder();
  const pfad = useBildpfad(bild.bild);
  const groesse = pfad ? verzeichnis?.get(pfad) : undefined;
  const form = groesse?.width && groesse.height ? groesse.width / groesse.height : 1.4;
  const liste = useRef<HTMLOListElement>(null);
  useEffect(() => {
    if (gewaehlt !== null) liste.current?.children[gewaehlt]?.scrollIntoView({ block: "nearest", behavior: gleitend() });
  }, [gewaehlt]);
  const waehle = (i: number) => setGewaehlt(i === gewaehlt ? null : i);
  return (
    <div className={`lies ${form < 1 ? "hoch" : ""}`} style={{ "--form": form } as React.CSSProperties}>
      <div className="blickfang">
        <Textbild bild={bild} nummern={nummern} />
        <div className="punkte">
          {stellen.map((s, i) => (
            <button key={i} type="button" style={{ left: `${s.x}%`, top: `${s.y}%` }} aria-pressed={i === gewaehlt} aria-label={`${i + 1}: ${s.name}`} onClick={() => waehle(i)}><span>{i + 1}</span></button>
          ))}
        </div>
      </div>
      <ol ref={liste}>
        {stellen.map((s, i) => (
          <li key={i} className={i === gewaehlt ? "jetzt" : undefined}><b>{s.name}</b><Text inhalt={s.text} lesetext nummern={nummern} /></li>
        ))}
      </ol>
    </div>
  );
}
