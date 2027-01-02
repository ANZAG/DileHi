import { FileText } from "lucide-react";

const SATZUNG_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/get-statutes-link`;

/**
 * Setzt {{satzung}} als Verweis auf die Satzung ein; im gedruckten Antrag
 * steht an derselben Stelle schlicht das Wort.
 */
export function MitSatzungslink({ text, verlinken }: { text: string; verlinken: boolean }) {
  const marke = "{{satzung}}";
  const teile = text.split(marke);
  if (teile.length === 1) return <>{text}</>;
  // Ohne Verweis bleibt das Wort stehen – der Satz ergibt weiterhin Sinn, und
  // wer die Satzung sehen will, fragt danach.
  if (!verlinken) return <>{teile.join("Satzung")}</>;
  return (
    <>
      {teile[0]}
      <a
        href={SATZUNG_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="text-primary underline inline-flex items-center gap-1"
        onClick={(e) => e.stopPropagation()}
      >
        <FileText size={12} aria-hidden="true" /> Satzung<span className="sr-only"> (öffnet in neuem Fenster)</span>
      </a>
      {teile.slice(1).join(marke)}
    </>
  );
}
