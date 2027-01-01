import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import MarkdownToolbar from "@/components/markdown/MarkdownToolbar";
import { ankuendigungSchluessel, legeAnkuendigungAn } from "@/daten/ankuendigungen";
import type { Veranstaltung } from "@/daten/veranstaltungen";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { nachMuster } from "@/lib/datumsmuster";

/**
 * Formular für eine neue Ankündigung.
 *
 * @param termin Die nächste Versammlung, solange noch niemand dazu eingeladen hat.
 */
export function NeueAnkuendigung({ termin, onFertig }: { termin?: Veranstaltung; onFertig: () => void }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [titel, setTitel] = useState(termin ? `Einladung: ${termin.title}` : "");
  const [inhalt, setInhalt] = useState("");
  const [laedtEin, setLaedtEin] = useState(!!termin);
  const feld = useRef<HTMLTextAreaElement>(null);
  const veroeffentliche = useMutation({
    mutationFn: () => legeAnkuendigungAn({ title: titel.trim(), content: inhalt, created_by: user!.id, ...(termin && laedtEin && { event_id: termin.id }) }),
    onSuccess: () => {
      toast({ variant: "erfolg", title: "Ankündigung erstellt" });
      onFertig();
      return qc.invalidateQueries({ queryKey: ankuendigungSchluessel.liste() });
    },
    meta: { fehler: "Nicht veröffentlicht" },
  });

  return (
    <form className="p-4 rounded-lg border bg-card mb-6 space-y-3" onSubmit={(e) => { e.preventDefault(); veroeffentliche.mutate(); }}>
      <input placeholder="Titel *" aria-label="Titel" value={titel} onChange={(e) => setTitel(e.target.value)} className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm" />
      {termin && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={laedtEin} onChange={(e) => setLaedtEin(e.target.checked)} />
          Lädt zur Versammlung am {nachMuster(termin.start_date, "d. MMMM")} ein. Nummerierte Zeilen werden zur Tagesordnung.
        </label>
      )}
      <div className="border rounded-md p-2 bg-background">
        <MarkdownToolbar textareaRef={feld} value={inhalt} onChange={setInhalt} />
        <textarea ref={feld} placeholder="Inhalt *" aria-label="Inhalt" value={inhalt} onChange={(e) => setInhalt(e.target.value)} className="w-full rounded-md border-0 bg-background px-1 py-1 text-sm min-h-[120px] focus:outline-none resize-none" />
      </div>
      <button type="submit" disabled={!titel.trim() || !inhalt.trim() || veroeffentliche.isPending} className="px-4 py-2 text-sm rounded-md bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50">Veröffentlichen</button>
    </form>
  );
}
