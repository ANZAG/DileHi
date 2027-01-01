import { useEffect, useMemo, useRef, useState } from "react";
import { Navigate, useParams, useSearchParams } from "react-router-dom";
import { Check, ChevronLeft, MessageSquarePlus } from "lucide-react";
import { Rahmen } from "@/components/bibliothek/Bausteine";
import { Ladekreis } from "@/components/ui/ladekreis";
import type { Anmerkung, Antrag, Vorgang } from "@/daten/werkstatt";
import { useKapitel } from "@/hooks/useBibliothek";
import { absatzweise, kapitelbloecke, sichtbareKapitel, type Kapitelblock, type Kapiteltext as Kapitel } from "@/lib/bibliothekKapitel";
import { WERKSTATT, gelesene, istBild, liestGerade, offene, wortlaut, type Betrachter } from "@/lib/werkstatt";
import { Kapiteltext } from "@/neu/components/bibliothek/Kapiteltext";
import { Leseabschluss, type Lesekapitel } from "@/neu/components/werkstatt/Leseabschluss";
import { Lesestelle, Notiz, Schreiben } from "@/neu/components/werkstatt/Anmerkungen";
import { useBuch } from "@/neu/hooks/useBuch";
import { useAnmerken, useAnmerkungLoeschen, useAntrag, useBetrachter, useKapitelMerken, useVorgaenge } from "@/neu/hooks/useWerkstatt";

/** In der Adresse steht nach dem letzten Kapitel dies. */
const ENDE = "ende";

interface Kapitelinhalt extends Lesekapitel {
  kurz?: string;
  text: Kapitel;
}

/** Die fertigen Kapitel des Bandes in Lesereihenfolge, der Einstieg zuerst. */
function useLesekapitel(band: string | null) {
  const { kapitel, laedt } = useBuch(band);
  const { data: texte = [], isLoading } = useKapitel();
  const liste = useMemo(() => {
    const titel = new Map(kapitel.map((k) => [k.nr, k]));
    return [...sichtbareKapitel(texte, band ?? "", false)]
      .sort(([a], [b]) => a - b)
      .map(([nr, text]): Kapitelinhalt => ({ nr, text, titel: nr === 0 ? "Einstieg" : titel.get(nr)?.titel ?? `Kapitel ${nr}`, kurz: titel.get(nr)?.text }));
  }, [texte, kapitel, band]);
  return { kapitel: liste, laedt: laedt || isLoading };
}

/** Ein Buch zum Prüfen und Gegenlesen, Kapitel für Kapitel. Jede Stelle lässt sich antippen und anmerken. */
export default function Lesen() {
  const { id = "" } = useParams();
  const ich = useBetrachter();
  const { data: vorgaenge, isLoading } = useVorgaenge();
  const { data: antrag, isLoading: antragLaedt } = useAntrag(id);
  const v = vorgaenge?.find((x) => x.id === id);
  const { kapitel, laedt } = useLesekapitel(antrag?.presentation_id ?? null);
  if (isLoading || antragLaedt || laedt) return <Ladekreis />;
  if (!v || !antrag || v.kind !== "book" || !liestGerade(v, ich) || !ich.id) return <Navigate to={`${WERKSTATT}/${id}`} replace />;
  return (
    <Rahmen krumen={[{ label: "Bücherwerkstatt", to: WERKSTATT }, { label: "Zum Stand", to: `${WERKSTATT}/${id}` }]} titel={v.title}>
      {kapitel.length ? <Lesebogen v={v} antrag={antrag} kapitel={kapitel} ich={ich} wer={ich.id} /> : <p className="leise">In der Bibliothek liegt noch kein Kapitel dieses Buches.</p>}
    </Rahmen>
  );
}

function Lesebogen({ v, antrag, kapitel, ich, wer }: { v: Vorgang; antrag: Antrag; kapitel: Kapitelinhalt[]; ich: Betrachter; wer: string }) {
  const [params, setParams] = useSearchParams();
  const merken = useKapitelMerken();
  const fertig = gelesene(antrag);
  const erledigt = (nr: number) => fertig.includes(nr) || offene(antrag.anmerkungen, nr).length > 0;
  // Festgehalten, sonst blätterte schon die erste Anmerkung ungefragt weiter.
  const [anfang] = useState(() => String(kapitel.find((k) => !erledigt(k.nr))?.nr ?? ENDE));
  const wo = params.get("kapitel") ?? anfang;
  const stelle = kapitel.findIndex((k) => String(k.nr) === wo);
  const k = kapitel[stelle];
  const zu = (nr: number | typeof ENDE) => setParams({ kapitel: String(nr) });
  const kopf = useRef<HTMLDivElement>(null);
  const erstes = useRef(true);
  useEffect(() => {
    if (erstes.current) {
      erstes.current = false;
      return;
    }
    const y = (kopf.current?.getBoundingClientRect().top ?? 0) + scrollY - 110;
    scrollTo({ top: Math.max(0, y) });
    kopf.current?.focus({ preventScroll: true });
  }, [wo]);

  const passt = () => {
    if (!erledigt(k.nr)) merken.mutate({ id: v.id, kapitel: k.nr, passt: true });
    // In der zweiten Runde führt „Passt so“ an den Kapiteln vorbei, die schon in Ordnung sind.
    zu(kapitel.slice(stelle + 1).find((x) => !erledigt(x.nr))?.nr ?? ENDE);
  };
  const zeichen = (nr: number) => {
    const offen = offene(antrag.anmerkungen, nr).length;
    if (offen) return <em className="marke">{offen}</em>;
    if (fertig.includes(nr)) return <Check aria-hidden strokeWidth={2.4} />;
    return antrag.anmerkungen.some((a) => a.chapter === nr) ? <small>neu</small> : null;
  };
  const nummer = (nr: number) => (nr === 0 ? "" : nr);
  return (
    <div className="werkstatt">
      <div className="lesen">
        <nav aria-label="Kapitel">
          <select className="nur-schmal" aria-label="Kapitel" value={k ? k.nr : ENDE} onChange={(e) => zu(e.target.value === ENDE ? ENDE : Number(e.target.value))}>
            {kapitel.map((x) => <option key={x.nr} value={x.nr}>{x.nr > 0 && `${x.nr}. `}{x.titel}{fertig.includes(x.nr) ? " ✓" : ""}</option>)}
            <option value={ENDE}>Abschluss</option>
          </select>
          <ol>
            {kapitel.map((x) => <li key={x.nr}><button type="button" aria-current={x === k || undefined} onClick={() => zu(x.nr)}><span>{nummer(x.nr)}</span><b>{x.titel}</b>{zeichen(x.nr)}</button></li>)}
            <li className="ab"><button type="button" aria-current={!k || undefined} onClick={() => zu(ENDE)}><span /><b>Abschluss</b></button></li>
          </ol>
        </nav>
        <article ref={kopf} tabIndex={-1}>
          {k ? (
            <Kapitelbogen
              key={k.nr}
              antrag={antrag}
              k={k}
              wer={wer}
              mitHinweis={!antrag.anmerkungen.length && stelle === 0}
              zurueck={stelle > 0 ? () => zu(kapitel[stelle - 1].nr) : undefined}
              weiter={passt}
            />
          ) : <Leseabschluss v={v} antrag={antrag} kapitel={kapitel} ich={ich} zuKapitel={zu} />}
        </article>
      </div>
    </div>
  );
}

/** Steht für „zum ganzen Kapitel“, wo sonst der Wortlaut einer Stelle steht. */
const KAPITEL = "";

/** Ein Kapitel mit seinen Anmerkungen und den zwei Wegen weiter. */
function Kapitelbogen({ antrag, k, wer, mitHinweis, zurueck, weiter }: {
  antrag: Antrag;
  k: Kapitelinhalt;
  wer: string;
  mitHinweis: boolean;
  zurueck?: () => void;
  weiter: () => void;
}) {
  const anmerken = useAnmerken();
  const loeschen = useAnmerkungLoeschen();
  const [schreibt, setSchreibt] = useState<string | null>(null);
  const stellen = useMemo(() => new Set(absatzweise(kapitelbloecke(k.text.body)).map(wortlaut)), [k.text.body]);
  // Was jemand anderes angemerkt hat und schon beantwortet ist, hilft beim Lesen nicht mehr.
  const hier = antrag.anmerkungen.filter((a) => a.chapter === k.nr && (a.author === wer || a.reply === null));
  const offen = offene(hier).length;

  const notiz = (a: Anmerkung, mitStelle = false) => {
    const dateien = antrag.dateien.filter((d) => d.note_id === a.id);
    return <Notiz key={a.id} a={a} dateien={dateien} mitStelle={mitStelle} onWeg={a.author === wer ? () => loeschen.mutate({ anmerkung: a, dateien }) : undefined} />;
  };
  const schreiben = (stelle: string) => schreibt === stelle && (
    <Schreiben
      zurStelle={stelle !== KAPITEL}
      laeuft={anmerken.isPending}
      onFertig={(text, datei) => anmerken.mutate(
        { antrag: antrag.id, mitglied: wer, kapitel: k.nr, stelle: stelle || null, text, datei, bild: !!datei && istBild(datei.name) },
        { onSuccess: () => setSchreibt(null) },
      )}
      onAbbruch={() => setSchreibt(null)}
    />
  );
  const umBlock = (block: Kapitelblock, inhalt: React.ReactElement) => {
    const stelle = wortlaut(block);
    const dazu = hier.filter((a) => a.passage === stelle);
    return (
      <Lesestelle aktiv={schreibt === stelle || offene(dazu).length > 0} onTipp={() => setSchreibt(stelle)} notizen={<>{dazu.map((a) => notiz(a))}{schreiben(stelle)}</>}>
        {inhalt}
      </Lesestelle>
    );
  };
  return (
    <>
      <h2>{k.titel}</h2>
      {k.kurz && <p className="kurz">{k.kurz}</p>}
      {mitHinweis && <p className="tipp-hinweis"><MessageSquarePlus aria-hidden strokeWidth={1.7} />Tippe auf eine Stelle, um etwas dazu zu schreiben.</p>}
      <div className="aufgeschlagen"><Kapiteltext kapitel={k.text} umBlock={umBlock} /></div>
      {hier.filter((a) => !a.passage || !stellen.has(a.passage)).map((a) => notiz(a, true))}
      {schreiben(KAPITEL)}
      <div className="fussleiste">
        {zurueck && <button type="button" className="rund" aria-label="Kapitel zurück" onClick={zurueck}><ChevronLeft aria-hidden strokeWidth={1.7} /></button>}
        <span />
        <button type="button" className="knopf hell" onClick={() => setSchreibt(KAPITEL)}>Anmerkung</button>
        <button type="button" className="knopf" onClick={weiter}>{offen ? "Weiter" : "Passt so"}</button>
      </div>
    </>
  );
}
