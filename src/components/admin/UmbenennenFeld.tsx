import { Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Eingabefeld zum Umbenennen an Ort und Stelle: Eingabe übernimmt, Escape bricht ab. */
export function UmbenennenFeld({ wert, setWert, uebernehmen, abbrechen }: {
  wert: string;
  setWert: (wert: string) => void;
  uebernehmen: () => void;
  abbrechen: () => void;
}) {
  return (
    <span className="flex gap-1">
      <Input
        value={wert}
        autoFocus
        onChange={(e) => setWert(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && wert.trim()) uebernehmen();
          if (e.key === "Escape") abbrechen();
        }}
      />
      <Button variant="ghost" size="icon" aria-label="Übernehmen" onClick={uebernehmen}>
        <Check size={15} />
      </Button>
      <Button variant="ghost" size="icon" aria-label="Abbrechen" onClick={abbrechen}>
        <X size={15} />
      </Button>
    </span>
  );
}
