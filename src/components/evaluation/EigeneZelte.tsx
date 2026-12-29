import { useRef, useState, type FormEvent } from "react";
import { Pencil, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Auswahl } from "@/components/ui/auswahl";
import { Feld } from "@/components/ui/feld";
import { Input } from "@/components/ui/input";
import { Gruppentitel } from "@/components/ui/label";
import { eigenesZelt, zeltgroesse, type EigenesZelt } from "./lagerzelte";
import { NEUES_ZELT, ZELTARTEN, eingabeAus, mitArt, zeltAus } from "./freierPlan";

const ARTEN = ZELTARTEN.map((a) => ({ wert: a.value, label: a.label }));

/** Zelte von Hand eintragen, ändern und wieder herausnehmen. */
export default function EigeneZelte({ titel = "Zelt dazustellen", taetigkeit = "Dazustellen", abgang = "herausnehmen", hinweis, zelte, onEintragen, onHerausnehmen }: {
  titel?: string;
  /** Beschriftung des Knopfs für ein neues Zelt. */
  taetigkeit?: string;
  /** Was das Kreuz hinter einem Zelt tut, für Vorleseprogramme. */
  abgang?: string;
  hinweis?: string;
  zelte: EigenesZelt[];
  /** Ein neues oder, mit bekannter Kennung, ein geändertes Zelt. */
  onEintragen: (zelt: EigenesZelt) => void;
  onHerausnehmen: (id: string) => void;
}) {
  const formular = useRef<HTMLFormElement>(null);
  const [eingabe, setEingabe] = useState(NEUES_ZELT);
  const [geaendert, setGeaendert] = useState<string | null>(null);
  const rund = ZELTARTEN.find((a) => a.value === eingabe.art)?.shape === "circle";
  const neues = zeltAus(eingabe, geaendert ?? crypto.randomUUID(), zelte.length + 1);

  const eintragen = (e: FormEvent) => {
    e.preventDefault();
    if (!neues) return;
    onEintragen(neues);
    // Art und Maße bleiben stehen: Oft folgt ein gleiches Zelt.
    setEingabe({ ...eingabe, name: "" });
    setGeaendert(null);
  };

  const aendere = (zelt: EigenesZelt) => {
    setEingabe(eingabeAus(zelt));
    setGeaendert(zelt.id);
    formular.current?.scrollIntoView({ block: "nearest" });
  };

  const brichAb = () => {
    setEingabe(NEUES_ZELT);
    setGeaendert(null);
  };

  const nimmHeraus = (id: string) => {
    if (id === geaendert) brichAb();
    onHerausnehmen(id);
  };

  const mass = (schluessel: "laenge" | "breite" | "seile", label: string) => (
    <div>
      <Feld label={label} labelClassName="text-xs">
        <Input
          className="h-9" inputMode="decimal" autoComplete="off" value={eingabe[schluessel]}
          onChange={(e) => setEingabe({ ...eingabe, [schluessel]: e.target.value })}
        />
      </Feld>
    </div>
  );

  return (
    <div className="space-y-4">
      <form ref={formular} onSubmit={eintragen} className="space-y-3">
        <div>
          <Gruppentitel className="text-sm block">{geaendert ? "Zelt ändern" : titel}</Gruppentitel>
          {hinweis && <p className="text-xs text-muted-foreground">{hinweis}</p>}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2 sm:col-span-1">
            <Feld label="Art" labelClassName="text-xs">
              <Auswahl wert={eingabe.art} onWechsel={(wert) => setEingabe(mitArt(eingabe, wert))} optionen={ARTEN} />
            </Feld>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <Feld label="Name (optional)" labelClassName="text-xs">
              <Input className="h-9" value={eingabe.name} placeholder="z. B. Küche" onChange={(e) => setEingabe({ ...eingabe, name: e.target.value })} />
            </Feld>
          </div>
          {rund ? mass("laenge", "Durchmesser in m") : <>{mass("laenge", "Länge in m")}{mass("breite", "Breite in m")}</>}
          {mass("seile", "Seile je Seite in m")}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" className="min-h-11" disabled={!neues}>
            {geaendert ? "Speichern" : <><Plus size={16} className="mr-1.5" /> {taetigkeit}</>}
          </Button>
          {geaendert && <Button type="button" variant="ghost" className="min-h-11" onClick={brichAb}>Abbrechen</Button>}
        </div>
      </form>

      {zelte.length > 0 && (
        <ul className="divide-y border-y text-sm" aria-label="Eingetragene Zelte">
          {zelte.map((z) => {
            const imPlan = eigenesZelt(z);
            return (
              <li key={z.id} className="flex items-center gap-1">
                <span className="flex-1 min-w-0 break-words">
                  {z.name}{imPlan && <span className="ml-1 text-muted-foreground">({zeltgroesse(imPlan)})</span>}
                </span>
                <Button variant="ghost" size="icon" className="h-11 w-11 shrink-0" aria-label={`${z.name} ändern`} onClick={() => aendere(z)}>
                  <Pencil size={16} />
                </Button>
                <Button variant="ghost" size="icon" className="h-11 w-11 shrink-0" aria-label={`${z.name} ${abgang}`} onClick={() => nimmHeraus(z.id)}>
                  <X size={16} />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
