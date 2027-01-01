import { useState } from "react";
import { createPortal } from "react-dom";
import { useParams } from "react-router-dom";
import { Printer } from "lucide-react";
import { Rahmen } from "@/components/bibliothek/Bausteine";
import { Checkbox } from "@/components/ui/checkbox";
import { Ladekreis } from "@/components/ui/ladekreis";
import { useDarstellungen, useKapitel } from "@/hooks/useBibliothek";
import { BLATTNAME, Druckbogen, blaetterZu, type Blattart } from "@/neu/components/bibliothek/spiele/Druckbogen";

const REGAL = { label: "Wissensbibliothek", to: "/intern/bibliothek" };

/** Diese Blätter braucht man nur, wenn das kleine Brett nicht reicht; sie sind nicht vorausgewählt. */
const AUF_WUNSCH: readonly Blattart[] = ["gross"];

const HOECHSTENS_WARTEN_MS = 8000;

/** Druckt erst, wenn die Bilder der Druckfassung da sind; sonst bliebe ihr Platz auf dem Papier leer. */
async function drucken() {
  const ende = Date.now() + HOECHSTENS_WARTEN_MS;
  const fehlt = () => !!document.querySelector(".druckbogen.nur-druck [data-laedt]") || [...document.querySelectorAll<HTMLImageElement>(".druckbogen.nur-druck img")].some((b) => !b.complete);
  while (fehlt() && Date.now() < ende) await new Promise((weiter) => setTimeout(weiter, 100));
  window.print();
}

/** Ein Spiel zum Ausdrucken: Blätter auswählen, ansehen, drucken. */
export default function Spieldruck() {
  const { kapitel: kapitelId, spiel: id } = useParams();
  const { data: kapitelliste = [], isLoading } = useKapitel();
  const { data: baende = [] } = useDarstellungen();
  const kapitel = kapitelliste.find((k) => k.id === kapitelId);
  const spiel = kapitel?.data.spiele?.find((s) => s.id === id);
  const [abgewaehlt, setAbgewaehlt] = useState<readonly Blattart[]>(AUF_WUNSCH);
  if (isLoading) return <Ladekreis />;
  const band = baende.find((b) => b.id === kapitel?.presentation_id);
  const krumen = [REGAL, ...(band && kapitel ? [{ label: band.title, to: `/intern/bibliothek/${band.id}#kapitel-${kapitel.chapter}` }] : []), { label: spiel?.name ?? "Spiel" }];
  if (!kapitel || !spiel) return <Rahmen krumen={krumen} titel="Spiel nicht gefunden"><p className="leise">Dieses Spiel gibt es nicht oder nicht mehr.</p></Rahmen>;
  const moeglich = blaetterZu(spiel);
  const blaetter = moeglich.filter((b) => !abgewaehlt.includes(b));
  const bogen = { spiel, blaetter, entwurf: kapitel.status !== "ready" };
  return (
    <Rahmen krumen={krumen} titel={`${spiel.name} zum Ausdrucken`}>
      <div className="druckseite">
        <div className="druckzeile">
          <button type="button" className="knopf gold" disabled={!blaetter.length} onClick={() => void drucken()}><Printer aria-hidden className="mr-2 h-5 w-5" /> Drucken</button>
          <p>A4, in Originalgröße: Im Druckfenster bei „Skalierung“ 100 % wählen. Anleitungen mit Rückseite beidseitig drucken.</p>
        </div>
        <fieldset className="blattwahl">
          <legend className="sr-only">Welche Blätter?</legend>
          {moeglich.map((b) => (
            <label key={b}><Checkbox checked={blaetter.includes(b)} onCheckedChange={(an) => setAbgewaehlt(an === true ? abgewaehlt.filter((a) => a !== b) : [...abgewaehlt, b])} />{BLATTNAME[b]}</label>
          ))}
        </fieldset>
        <Druckbogen {...bogen} />
        {/* Gedruckt wird eine zweite Fassung außerhalb des Seitenrahmens: Nur so beginnt jedes Blatt auf einer neuen Seite. */}
        {createPortal(<Druckbogen {...bogen} className="nur-druck" />, document.body)}
      </div>
    </Rahmen>
  );
}
