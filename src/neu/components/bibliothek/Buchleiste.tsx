import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Library, Menu, Search } from "lucide-react";
import { TeilenKnopf } from "@/components/bibliothek/Teilen";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useBibliotheksrechte, useThemen } from "@/hooks/useBibliothek";
import { useBuch, type Buchkapitel } from "@/neu/hooks/useBuch";
import { Inhaltsverzeichnis } from "./Inhaltsverzeichnis";
import { Nachschlagefenster } from "./Nachschlagen";

/** Lange Kapitelnamen in einem Wort, damit alle zehn nebeneinander in die Leiste passen. */
const KURZ: Record<string, string> = {
  "Weg in die Rolle": "Weg",
  "Rollen und Ränge": "Rollen",
  "Kleidung und Ausrüstung": "Ausrüstung",
  "Dienst und Alltag": "Dienst",
  "Weg ins Spiel": "Weg",
  "Wer spielte was": "Spieler",
  "Spiele und Regeln": "Spiele",
  "Freizeit ohne Brett": "Freizeit",
  "Bretter, Figuren und Würfel": "Bretter",
  "Spiel im Alltag": "Alltag",
};
/** Länger darf ein Kapitelname in der Leiste nicht sein. */
const LEISTENBREITE = 92;

const kurzname = (titel: string) => KURZ[titel] ?? titel;

/** Das Kapitel, das auf der Seite des Bandes gerade oben steht. */
function useSichtbaresKapitel(kapitel: Buchkapitel[], an: boolean): number | null {
  const [nr, setNr] = useState<number | null>(null);
  useEffect(() => {
    if (!an) return setNr(null);
    let geplant = 0;
    const messen = () => {
      geplant = 0;
      const erreicht = kapitel.filter((k) => (document.getElementById(`kapitel-${k.nr}`)?.getBoundingClientRect().top ?? Infinity) < innerHeight / 3);
      setNr(erreicht[erreicht.length - 1]?.nr ?? null);
    };
    const planen = () => { geplant ||= requestAnimationFrame(messen); };
    messen();
    window.addEventListener("scroll", planen, { passive: true });
    return () => { window.removeEventListener("scroll", planen); cancelAnimationFrame(geplant); };
  }, [kapitel, an]);
  return nr;
}

/** So fein rückt die Lesestandslinie vor; die Leiste ist auf dem Handy schmaler als so viele Bildpunkte. */
const STRICHE = 400;

/** Zieht auf der Seite des Bandes die Linie mit, die zeigt, wie viel davon schon gelesen ist. */
function useFortschritt(kapitel: Buchkapitel[], an: boolean) {
  const leiste = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!an) {
      leiste.current?.style.removeProperty("--fort");
      return;
    }
    let geplant = 0;
    let gezogen = "";
    const messen = () => {
      geplant = 0;
      const linie = innerHeight / 2;
      const oben = kapitel.map((k) => document.getElementById(`kapitel-${k.nr}`)?.getBoundingClientRect().top ?? Infinity);
      const n = oben.filter((y) => y < linie).length;
      const ende = oben[n] ?? document.querySelector(".aufgeschlagen")?.getBoundingClientRect().bottom ?? linie;
      const imKapitel = n ? Math.min(1, (linie - oben[n - 1]) / (ende - oben[n - 1])) : 0;
      const fort = String(Math.round((n ? (n - 1 + imKapitel) / kapitel.length : 0) * STRICHE) / STRICHE);
      // Jede Änderung lässt den Browser die Leiste samt Milchglas neu rechnen; beim feinen Rollen wäre das in jedem Bild.
      if (fort === gezogen) return;
      gezogen = fort;
      leiste.current?.style.setProperty("--fort", fort);
    };
    const planen = () => { geplant ||= requestAnimationFrame(messen); };
    messen();
    window.addEventListener("scroll", planen, { passive: true });
    return () => { window.removeEventListener("scroll", planen); cancelAnimationFrame(geplant); };
  }, [kapitel, an]);
  return leiste;
}

/**
 * Die schwebende Leiste eines Bandes: zurück ins Regal, das
 * Inhaltsverzeichnis, die Kapitel und das Nachschlagen. Sie steht
 * auf jeder Seite des Bandes, auch bei Karten und Bildtafeln.
 */
export function Buchleiste({ id }: { id: string }) {
  const { pathname, search } = useLocation();
  const { band, kapitel } = useBuch(id);
  const { data: themen = [] } = useThemen();
  const { pflegen } = useBibliotheksrechte();
  const aufgeschlagen = pathname === `/intern/bibliothek/${id}` && !search.includes("reiter=");
  const gelesen = useSichtbaresKapitel(kapitel, aufgeschlagen);
  const leiste = useFortschritt(kapitel, aufgeschlagen && !!band);
  const [inhalt, setInhalt] = useState(false);

  useEffect(() => { setInhalt(false); }, [pathname, search]);

  if (!band) return null;
  const thema = pathname.includes("/thema/") ? themen.find((t) => t.id === pathname.split("/").pop()) : undefined;
  const aktiv = thema?.chapter ?? gelesen;
  const offenesKapitel = kapitel.find((k) => k.nr === aktiv);
  // Eigene Kapitelnamen eines Bandes können zu lang sein; dann tragen die Zahlen die Leiste.
  const mitNamen = kapitel.reduce((n, k) => n + kurzname(k.titel).length, 0) <= LEISTENBREITE;
  const ziel = (nr: number) => `/intern/bibliothek/${id}#kapitel-${nr}`;

  return (
    <div className="buchleiste glas" ref={leiste}>
      <Link to="/intern/bibliothek" className="regalweg"><Library aria-hidden strokeWidth={1.7} /><span>Regal</span></Link>
      <Dialog open={inhalt} onOpenChange={setInhalt}>
        <DialogTrigger asChild>
          <button type="button" className="inhaltsknopf">
            <Menu aria-hidden strokeWidth={1.7} />
            <span className="wort">Inhalt</span>
            {offenesKapitel && <span className="hier"><i>{offenesKapitel.nr}</i> {kurzname(offenesKapitel.titel)}</span>}
          </button>
        </DialogTrigger>
        <DialogContent className="inhaltsblatt" aria-describedby={undefined}>
          <DialogTitle>{band.title}</DialogTitle>
          <Inhaltsverzeichnis id={id} kapitel={kapitel} aktiv={aktiv} seite={thema?.id} onGewaehlt={() => setInhalt(false)} />
        </DialogContent>
      </Dialog>
      <nav aria-label="Kapitel" className={mitNamen ? "namen" : ""}>
        {kapitel.map((k) => (
          <Link key={k.nr} to={ziel(k.nr)} aria-label={`Kapitel ${k.nr}: ${k.titel}`} aria-current={k.nr === aktiv ? "true" : undefined}>
            {mitNamen ? kurzname(k.titel) : k.nr}{!mitNamen && k.nr === aktiv && <span>{k.titel}</span>}
          </Link>
        ))}
      </nav>
      {pflegen && <TeilenKnopf darstellung={id} />}
      <Nachschlagefenster band={id}>
        <button type="button" className="nachschlagen" aria-label="Nachschlagen"><Search aria-hidden strokeWidth={1.7} /><span>Nachschlagen</span></button>
      </Nachschlagefenster>
    </div>
  );
}
