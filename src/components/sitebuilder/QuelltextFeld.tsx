import { useEffect, useState } from "react";
import { AutoField, FieldLabel } from "@puckeditor/core";
import { Code2, Eye } from "lucide-react";
import { FLIESSTEXT_FELD } from "./fliesstextFeld";

/**
 * Text bearbeiten – wahlweise im Editor oder als Quelltext.
 *
 * Der Quelltext hilft, wenn im Editor etwas hängt, etwa eine aus Word
 * eingefügte Formatierung; die Vorgabe bleibt der Editor.
 */
export default function QuelltextFeld({
  value,
  onChange,
  readOnly,
}: {
  value: unknown;
  onChange: (v: unknown) => void;
  readOnly?: boolean;
}) {
  const [quelltext, setQuelltext] = useState(false);
  const [entwurf, setEntwurf] = useState("");

  // Ohne das stünde im Quelltextfeld noch der Stand vom letzten Mal.
  useEffect(() => {
    if (quelltext) setEntwurf(typeof value === "string" ? value : "");
  }, [quelltext, value]);

  return (
    <div>
      {quelltext ? (
        <FieldLabel label="Text (Quelltext)">
          <textarea
            value={entwurf}
            readOnly={readOnly}
            rows={12}
            spellCheck={false}
            onChange={(e) => setEntwurf(e.target.value)}
            // Erst beim Verlassen übernehmen: Bei jedem Tastendruck zu
            // speichern würde den Editor bei halb geschriebenen Elementen
            // durcheinanderbringen.
            onBlur={() => onChange(entwurf)}
            className="w-full rounded-md border bg-background px-2 py-1.5 font-mono text-xs leading-relaxed"
          />
        </FieldLabel>
      ) : (
        <AutoField
          // Das echte Rich-Text-Feld von Puck, keine Nachbildung – mit den
          // Erweiterungen, sonst verwürfe der Editor Bilder, Tabellen und
          // Spalten beim Öffnen.
          field={FLIESSTEXT_FELD as never}
          value={value}
          onChange={onChange as never}
          readOnly={readOnly}
        />
      )}

      <button
        type="button"
        onClick={() => {
          // Der Quelltext wird sonst erst beim Verlassen des Feldes gesichert.
          if (quelltext) onChange(entwurf);
          setQuelltext(!quelltext);
        }}
        className="mt-1.5 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
      >
        {quelltext ? <Eye size={12} /> : <Code2 size={12} />}
        {quelltext ? "Zurück zum Editor" : "Quelltext bearbeiten"}
      </button>
    </div>
  );
}
