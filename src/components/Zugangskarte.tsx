import type { ReactNode } from "react";
import { Loader2, Lock } from "lucide-react";
import { EINBLENDEN } from "@/lib/einblenden";

/** Mitte der Seite rund um Anmeldung und Passwort. */
export const Zugangsmitte = ({ children }: { children: ReactNode }) => (
  <div className="min-h-[70vh] flex items-center justify-center px-4">{children}</div>
);

/** Kopf mit Schloss und darunter das Formular – für Anmeldung und Passwort. */
export function Zugangskarte({ titel, text, children }: { titel: string; text?: string; children: ReactNode }) {
  return (
    <Zugangsmitte>
      <div className={`${EINBLENDEN} w-full max-w-sm`}>
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-primary/10 text-primary mb-4">
            <Lock size={24} />
          </div>
          <h1 className="font-serif text-2xl font-bold">{titel}</h1>
          {text && <p className="text-sm text-muted-foreground mt-2">{text}</p>}
        </div>
        {children}
      </div>
    </Zugangsmitte>
  );
}

/** Rahmen des Formulars in der {@link Zugangskarte}. */
export const ZUGANGSFORMULAR = "p-6 rounded-lg border bg-card space-y-4";

/** Der Knopf, der das Formular abschickt. */
export function Zugangsknopf({ laeuft, children }: { laeuft: boolean; children: ReactNode }) {
  return (
    <button
      type="submit"
      disabled={laeuft}
      className="flex h-10 w-full items-center justify-center gap-2 rounded-md bg-primary text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
    >
      {laeuft && <Loader2 size={16} className="animate-spin" />}
      {children}
    </button>
  );
}
