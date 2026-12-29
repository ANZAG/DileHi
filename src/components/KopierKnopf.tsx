import { Check, Copy } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { useKopieren } from "@/hooks/useKopieren";

interface Props extends Omit<ButtonProps, "onClick" | "children"> {
  text: string;
  /** Was kopiert wird, für die Vorlesehilfe: „Einladungslink kopieren“. */
  label: string;
}

/** Legt einen Text in die Zwischenablage; ein Haken bestätigt es kurz. */
export default function KopierKnopf({ text, label, ...knopf }: Props) {
  const { kopiert, kopiere } = useKopieren();
  return (
    <Button type="button" variant="outline" size="icon" disabled={!text} aria-label={label} {...knopf} onClick={() => kopiere(text)}>
      {kopiert === text ? <Check size={15} className="text-emerald-600" /> : <Copy size={15} />}
    </Button>
  );
}
