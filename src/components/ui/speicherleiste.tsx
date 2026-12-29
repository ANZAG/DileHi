import { Loader2, Save } from "lucide-react";

/**
 * Bleibt am unteren Rand stehen und sagt, ob etwas offen ist. Der Knopf gehört
 * zur ganzen Seite, nicht zu dem Kasten, unter dem er sonst landet.
 */
export function Speicherleiste({ geaendert, laeuft, onSpeichern }: {
  geaendert: boolean;
  laeuft: boolean;
  onSpeichern: () => void;
}) {
  return (
    <div className="sticky bottom-0 z-10 -mx-4 mt-6 flex items-center gap-3 border-t bg-background/95 px-4 py-3 backdrop-blur">
      <p role="status" className={`text-sm ${geaendert ? "font-medium text-foreground" : "text-muted-foreground"}`}>
        {geaendert ? "Noch nicht gespeichert" : "Alles gespeichert"}
      </p>
      <button
        type="button"
        onClick={onSpeichern}
        disabled={laeuft}
        className="ml-auto flex h-10 items-center justify-center gap-2 rounded-md bg-primary px-6 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
      >
        {laeuft ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
        Speichern
      </button>
    </div>
  );
}
