import { useState } from "react";
import { MoreHorizontal, Trash2, type LucideIcon } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import HalteKnopf from "@/components/ui/HalteKnopf";

export interface SeitenTat { name: string; Zeichen: LucideIcon; tun: () => void }

/** Alles, was sich mit einer gescannten Seite tun lässt, in einem Menü statt in einer Reihe kleiner Symbole. */
export default function SeitenMenue({ nummer, taten, loeschen }: { nummer: number; taten: SeitenTat[]; loeschen: () => void }) {
  const [offen, setOffen] = useState(false);
  const [fragt, setFragt] = useState(false);
  const zu = () => { setOffen(false); setFragt(false); };
  return (
    <Popover open={offen} onOpenChange={(o) => (o ? setOffen(true) : zu())}>
      <PopoverTrigger className="seitenmenue" aria-label={`Seite ${nummer} bearbeiten`}><MoreHorizontal aria-hidden /></PopoverTrigger>
      <PopoverContent align="end" className="themamenue">
        {taten.map(({ name, Zeichen, tun }) => <button key={name} type="button" onClick={() => { zu(); tun(); }}><Zeichen aria-hidden />{name}</button>)}
        {fragt ? <HalteKnopf breit onGehalten={() => { zu(); loeschen(); }} /> : <button type="button" className="rot" onClick={() => setFragt(true)}><Trash2 aria-hidden />Löschen</button>}
      </PopoverContent>
    </Popover>
  );
}
