import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface Props {
  /** Name des Felds für die Vorlesehilfe. */
  label: string;
  platzhalter: string;
  laeuft: boolean;
  onAnlegen: (name: string) => void;
  onAbbrechen: () => void;
  className?: string;
}

/** Eine Zeile, in der ein neuer Listeneintrag nur einen Namen bekommt. */
export function NeueZeile({ label, platzhalter, laeuft, onAnlegen, onAbbrechen, className = "" }: Props) {
  const [name, setName] = useState("");
  const bereit = !!name.trim() && !laeuft;
  return (
    <form
      className={`flex flex-wrap items-center gap-2 ${className}`}
      onSubmit={(e) => { e.preventDefault(); if (bereit) onAnlegen(name.trim()); }}
    >
      <Input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        aria-label={label}
        placeholder={platzhalter}
        className="h-9 flex-1 min-w-40"
      />
      <Button type="submit" size="sm" disabled={!bereit}>Anlegen</Button>
      <Button type="button" size="sm" variant="ghost" onClick={onAbbrechen}>Abbrechen</Button>
    </form>
  );
}
