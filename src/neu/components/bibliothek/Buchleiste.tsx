import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Library, Menu, Search } from "lucide-react";
import { TeilenKnopf } from "@/components/bibliothek/Teilen";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useBibliotheksrechte, useThemen } from "@/hooks/useBibliothek";
import { useBuch, type Buchkapitel } from "@/neu/hooks/useBuch";
import { Nachschlagen } from "./Nachschlagen";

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

/**
 * Die schwebende Leiste eines Bandes: zurück ins Regal, das
 * Inhaltsverzeichnis, die Kapitel als Zahlen und das Nachschlagen. Sie steht
 * auf jeder Seite des Bandes, auch bei Karten und Bildtafeln.
 */
export function Buchleiste({ id }: { id: string }) {
  const { pathname, search } = useLocation();
  const { band, kapitel } = useBuch(id);
  const { data: themen = [] } = useThemen();
  const { pflegen } = useBibliotheksrechte();
  const aufgeschlagen = pathname === `/intern/bibliothek/${id}` && !search.includes("reiter=");
  const gelesen = useSichtbaresKapitel(kapitel, aufgeschlagen);
  const [inhalt, setInhalt] = useState(false);
  const [suche, setSuche] = useState(false);

  useEffect(() => { setInhalt(false); setSuche(false); }, [pathname, search]);

  if (!band) return null;
  const thema = pathname.includes("/thema/") ? themen.find((t) => t.id === pathname.split("/").pop()) : undefined;
  const aktiv = thema?.chapter ?? gelesen;
  const ziel = (nr: number) => `/intern/bibliothek/${id}#kapitel-${nr}`;

  return (
    <div className="buchleiste glas">
      <Link to="/intern/bibliothek" className="regalweg"><Library aria-hidden strokeWidth={1.7} /><span>Regal</span></Link>
      <Dialog open={inhalt} onOpenChange={setInhalt}>
        <DialogTrigger asChild>
          <button type="button" className="inhaltsknopf">
            <Menu aria-hidden strokeWidth={1.7} /> Inhalt
          </button>
        </DialogTrigger>
        <DialogContent className="inhaltsblatt" aria-describedby={undefined}>
          <DialogTitle>{band.title}</DialogTitle>
          <ol>
            {kapitel.map((k) => (
              <li key={k.nr}>
                <Link to={ziel(k.nr)} onClick={() => setInhalt(false)} aria-current={k.nr === aktiv ? "true" : undefined}><i>{k.nr}</i><b>{k.titel}</b></Link>
                <ul>
                  {k.themen.map((t) => (
                    <li key={t.id} className={t.parent_id && k.themen.some((e) => e.id === t.parent_id) ? "tiefer" : ""}>
                      <Link to={`/intern/bibliothek/thema/${t.id}`} onClick={() => setInhalt(false)} aria-current={t.id === thema?.id ? "page" : undefined}>{t.title}</Link>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </DialogContent>
      </Dialog>
      <nav aria-label="Kapitel">
        {kapitel.map((k) => (
          <Link key={k.nr} to={ziel(k.nr)} aria-label={`Kapitel ${k.nr}: ${k.titel}`} data-name={k.titel} aria-current={k.nr === aktiv ? "true" : undefined}>
            {k.nr}{k.nr === aktiv && <span>{k.titel}</span>}
          </Link>
        ))}
      </nav>
      {pflegen && <TeilenKnopf darstellung={id} />}
      <Dialog open={suche} onOpenChange={setSuche}>
        <DialogTrigger asChild>
          <button type="button" className="nachschlagen" aria-label="Nachschlagen"><Search aria-hidden strokeWidth={1.7} /><span>Nachschlagen</span></button>
        </DialogTrigger>
        <DialogContent className="suchblatt" aria-describedby={undefined}>
          <DialogTitle>Nachschlagen</DialogTitle>
          <Nachschlagen band={id} />
        </DialogContent>
      </Dialog>
    </div>
  );
}
