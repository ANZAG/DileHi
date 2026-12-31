import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Rueckfrage } from "@/components/ui/rueckfrage";

/**
 * Hält die Seite fest, solange es ungespeicherte Änderungen gibt.
 *
 * Neuladen und Schließen des Reiters fängt der Browser mit seiner eigenen
 * Warnung ab. Ein Klick auf einen Link innerhalb der Anwendung – im Seitenkopf,
 * im Menü, irgendwo – wird angehalten; an der Stelle dieser Komponente
 * erscheint dann eine Rückfrage. Die Anwendung läuft im `BrowserRouter`, der
 * `useBlocker` nicht kennt; deshalb der Weg über den Klick.
 *
 * Wechsel, die ohne Link geschehen (Knöpfe, die eine Ansicht umschalten),
 * erreicht der Schutz nicht.
 */
export function VerlassenSchutz({
  aktiv,
  frage = "Es gibt ungespeicherte Änderungen. Seite trotzdem verlassen?",
  hinweis = "Was du nicht gespeichert hast, geht dabei verloren.",
  className,
}: {
  /** Gibt es gerade Ungespeichertes? */
  aktiv: boolean;
  /** Die Rückfrage, wenn etwas anderes als Ungespeichertes verloren geht. */
  frage?: string;
  /** Was beim Verlassen mit dem Ungespeicherten geschieht. */
  hinweis?: string;
  className?: string;
}) {
  const navigate = useNavigate();
  const [ziel, setZiel] = useState<string | null>(null);

  useEffect(() => {
    if (!aktiv) {
      setZiel(null);
      return;
    }
    const warnen = (e: BeforeUnloadEvent) => e.preventDefault();
    const abfangen = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = e.target instanceof Element ? e.target.closest("a[href]") : null;
      if (!(link instanceof HTMLAnchorElement)) return;
      if ((link.target && link.target !== "_self") || link.hasAttribute("download")) return;
      const url = new URL(link.href, window.location.href);
      // Fremde Seiten verlässt der Browser selbst, und dafür warnt beforeunload.
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      // Im Einfangen auf dem Dokument, bevor React Router den Klick sieht.
      e.preventDefault();
      e.stopPropagation();
      setZiel(url.pathname + url.search + url.hash);
    };
    window.addEventListener("beforeunload", warnen);
    document.addEventListener("click", abfangen, true);
    return () => {
      window.removeEventListener("beforeunload", warnen);
      document.removeEventListener("click", abfangen, true);
    };
  }, [aktiv]);

  if (!ziel) return null;
  return (
    <Rueckfrage
      className={className}
      frage={frage}
      hinweis={hinweis}
      bestaetigen="Verlassen"
      onBestaetigen={() => {
        setZiel(null);
        navigate(ziel);
      }}
      onAbbrechen={() => setZiel(null)}
    />
  );
}
