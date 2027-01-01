import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { BookMarked, BookOpenText, FileText, Image as ImageIcon, Loader2, Search } from "lucide-react";
import { StufeAbzeichen } from "@/components/bibliothek/Bausteine";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useKarten, useSuche } from "@/hooks/useBibliothek";
import type { Treffer } from "@/lib/bibliothek";

const ART: Record<Treffer["kind"], { label: string; mehrzahl: string; pfad: string; icon: typeof FileText }> = {
  topic: { label: "Themenseite", mehrzahl: "Themenseiten", pfad: "thema", icon: BookOpenText },
  card: { label: "Karte", mehrzahl: "Belegkarten", pfad: "karte", icon: FileText },
  source: { label: "Quelle", mehrzahl: "Quellen", pfad: "quelle", icon: BookMarked },
  plate: { label: "Bildtafel", mehrzahl: "Bildtafeln", pfad: "tafel", icon: ImageIcon },
};
const ARTEN = Object.keys(ART) as Treffer["kind"][];

/** Mehr liefert die Datenbank je Suche nicht. */
const HOECHSTENS = 60;

/** Ab so vielen Zeichen wird gesucht. */
export const SUCHT_AB = 2;

/** Das Suchfeld; es meldet den Begriff erst, wenn kurz niemand tippt. */
export function Suchfeld({ wert, onBegriff, platzhalter, laedt, autoFocus }: {
  /** Der Begriff von außen, etwa aus „Häufig gesucht“. */
  wert: string;
  onBegriff: (begriff: string) => void;
  platzhalter: string;
  laedt: boolean;
  autoFocus?: boolean;
}) {
  const [eingabe, setEingabe] = useState(wert);
  const gemeldet = useRef(wert);
  // Nur was nicht aus diesem Feld kommt, ersetzt die Eingabe; sonst verschwände,
  // was jemand schon weitergetippt hat.
  useEffect(() => {
    if (wert === gemeldet.current) return;
    gemeldet.current = wert;
    setEingabe(wert);
  }, [wert]);
  useEffect(() => {
    if (eingabe === gemeldet.current) return;
    const t = setTimeout(() => {
      gemeldet.current = eingabe;
      onBegriff(eingabe);
    }, 250);
    return () => clearTimeout(t);
  }, [eingabe, onBegriff]);
  return (
    <label className="suchfeld">
      <Search aria-hidden strokeWidth={1.7} />
      <input
        type="search"
        value={eingabe}
        onChange={(e) => setEingabe(e.target.value)}
        placeholder={platzhalter}
        aria-label="In der Wissensbibliothek suchen"
        autoFocus={autoFocus}
      />
      {laedt && <Loader2 className="animate-spin" aria-hidden />}
    </label>
  );
}

/** Die Treffer einer Suche, nach Art filterbar. Themenseiten stehen mit ihrer Kurzantwort da. */
export function Trefferliste({ treffer: alle, laedt }: { treffer: Treffer[]; laedt: boolean }) {
  const { data: karten = [] } = useKarten();
  const [gewaehlt, setArt] = useState<Treffer["kind"] | null>(null);
  const arten = ARTEN.filter((a) => alle.some((t) => t.kind === a));
  const art = gewaehlt && arten.includes(gewaehlt) ? gewaehlt : null;
  const treffer = art ? alle.filter((t) => t.kind === art) : alle;

  return (
    <section aria-live="polite" className="trefferliste">
      <p className="leise">{!alle.length && !laedt ? "Nichts gefunden." : `${alle.length}${alle.length === HOECHSTENS ? "+" : ""} Treffer`}</p>
      {arten.length > 1 && (
        <div role="group" aria-label="Treffer nach Art" className="arten">
          {[null, ...arten].map((a) => (
            <button key={a ?? "alle"} type="button" aria-pressed={art === a} onClick={() => setArt(a)}>
              {a ? ART[a].mehrzahl : "Alle"} <span>{a ? alle.filter((t) => t.kind === a).length : alle.length}</span>
            </button>
          ))}
        </div>
      )}
      <ul>
        {treffer.map((t) => {
          const { label, pfad, icon: Bild } = ART[t.kind];
          const karte = t.kind === "card" ? karten.find((k) => k.id === t.id) : undefined;
          return (
            <li key={`${t.kind}-${t.id}`}>
              <Link to={`/intern/bibliothek/${pfad}/${t.id}`}>
                {karte ? <StufeAbzeichen stufe={karte.grade} /> : <Bild aria-hidden strokeWidth={1.7} />}
                <span>
                  <b>{t.title}</b>
                  {t.kind === "topic" && t.summary && <span className="kurz">{t.summary}</span>}
                  <small>{label} {t.id}</small>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * Nachschlagen, ohne den Band zu verlassen: Treffer aus diesem Band stehen
 * vorn, die aus den übrigen und die Quellen danach.
 */
export function Nachschlagen({ band }: { band: string }) {
  const [begriff, setBegriff] = useState("");
  const { data: gefunden = [], isFetching } = useSuche(begriff);
  const sucht = begriff.trim().length >= SUCHT_AB;
  const treffer = [...gefunden].sort((a, b) => Number(b.presentation_id === band) - Number(a.presentation_id === band));
  return (
    <>
      <Suchfeld wert={begriff} onBegriff={setBegriff} platzhalter="Stichwort, Wortlaut oder Kartennummer" laedt={isFetching} autoFocus />
      {sucht && <Trefferliste treffer={treffer} laedt={isFetching} />}
    </>
  );
}

/** Das Nachschlagen in einem Fenster; `children` ist der Knopf, der es öffnet. */
export function Nachschlagefenster({ band, children }: { band: string; children: ReactNode }) {
  const { pathname, search } = useLocation();
  const [offen, setOffen] = useState(false);
  useEffect(() => setOffen(false), [pathname, search]);
  return (
    <Dialog open={offen} onOpenChange={setOffen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="suchblatt" aria-describedby={undefined}>
        <DialogTitle>Nachschlagen</DialogTitle>
        <Nachschlagen band={band} />
      </DialogContent>
    </Dialog>
  );
}
