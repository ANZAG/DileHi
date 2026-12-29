import { useEffect, useState } from "react";
import { Loader2, Save } from "lucide-react";
import { Seitenkopf } from "@/components/intern/Seitenkopf";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { Input } from "@/components/ui/input";
import { VerlassenSchutz } from "@/components/ui/verlassenSchutz";
import { EINBLENDEN_SEITE } from "@/lib/einblenden";
import { PASSWORT_LAENGE } from "@/lib/passwort";
import { SEITE } from "@/lib/layout";
import { fehlermeldung } from "@/lib/fehlermeldung";
import { ClaudeVerbindung } from "@/components/konto/ClaudeVerbindung";

/**
 * Zugangsdaten: E-Mail-Adresse und Passwort.
 *
 * Eigene Seite, nicht im Profil: Das sind keine Mitgliedsdaten, sondern die
 * Anmeldung. Ein Fehler hier sperrt aus, und die neue E-Mail-Adresse gilt erst
 * nach Bestätigung – beides hat im Kasten unter Anschrift und Zeltmaßen nichts
 * verloren.
 */
const Konto = () => {
  const { user } = useAuth();
  const { toast } = useToast();

  const [email, setEmail] = useState("");
  const [neuesPasswort, setNeuesPasswort] = useState("");
  const [passwortWiederholt, setPasswortWiederholt] = useState("");
  const [speichert, setSpeichert] = useState(false);

  useEffect(() => {
    if (user) setEmail(user.email || "");
  }, [user]);

  const geaendert = email !== (user?.email || "") || Boolean(neuesPasswort || passwortWiederholt);

  const speichern = async () => {
    if (!user) return;

    // Vor dem ersten Schreibzugriff: Sonst stünde die neue E-Mail-Adresse schon
    // fest, während die Meldung nur vom Passwort spricht.
    if (neuesPasswort && neuesPasswort !== passwortWiederholt) {
      toast({ title: "Die beiden Passwörter stimmen nicht überein", variant: "destructive" });
      return;
    }
    if (neuesPasswort && neuesPasswort.length < PASSWORT_LAENGE) {
      toast({ title: `Das Passwort braucht mindestens ${PASSWORT_LAENGE} Zeichen`, variant: "destructive" });
      return;
    }

    setSpeichert(true);
    try {
      if (email !== user.email) {
        const { error } = await supabase.auth.updateUser({ email });
        if (error) throw error;
        toast({ variant: "erfolg", title: "Bestätigungsmail gesendet", description: "Bitte bestätige die neue E-Mail-Adresse." });
      }
      if (neuesPasswort) {
        const { error } = await supabase.auth.updateUser({ password: neuesPasswort });
        if (error) throw error;
        toast({ variant: "erfolg", title: "Passwort geändert" });
      }
      setNeuesPasswort("");
      setPasswortWiederholt("");
    } catch (err) {
      toast({ title: "Fehler", description: fehlermeldung(err), variant: "destructive" });
    }
    setSpeichert(false);
  };

  return (
    <div className={SEITE}>
      <div className={EINBLENDEN_SEITE}>
        <Seitenkopf krumen={[{ label: "Mein Profil", to: "/intern/profil" }]} titel="Zugangsdaten" />
        <VerlassenSchutz aktiv={geaendert} className="mb-6 max-w-xl rounded-lg border bg-card p-4" />

        <div className="max-w-xl space-y-6">
          <div className="p-6 rounded-lg border bg-card space-y-4">
            <h2 className="font-serif text-lg font-semibold">E-Mail-Adresse</h2>
            <p id="email-hinweis" className="text-xs text-muted-foreground">
              Damit meldest du dich an. Eine neue Adresse gilt erst, wenn du den Link in der
              Bestätigungsmail angeklickt hast – bis dahin bleibt die alte gültig.
            </p>
            <div>
              <label htmlFor="konto-email" className="text-sm font-medium mb-1.5 block">E-Mail</label>
              <Input
                id="konto-email"
                type="email"
                autoComplete="email"
                aria-describedby="email-hinweis"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </div>

          <div className="p-6 rounded-lg border bg-card space-y-4">
            <h2 className="font-serif text-lg font-semibold">Passwort</h2>
            <p id="passwort-hinweis" className="text-xs text-muted-foreground">
              Mindestens {PASSWORT_LAENGE} Zeichen. Leer lassen, wenn das bisherige bleiben soll.
            </p>
            <div>
              <label htmlFor="konto-neues-passwort" className="text-sm font-medium mb-1.5 block">Neues Passwort</label>
              <Input
                id="konto-neues-passwort"
                type="password"
                autoComplete="new-password"
                aria-describedby="passwort-hinweis"
                value={neuesPasswort}
                onChange={(e) => setNeuesPasswort(e.target.value)}
                placeholder="••••••••"
              />
            </div>
            <div>
              <label htmlFor="konto-passwort-wiederholt" className="text-sm font-medium mb-1.5 block">Passwort bestätigen</label>
              <Input
                id="konto-passwort-wiederholt"
                type="password"
                autoComplete="new-password"
                value={passwortWiederholt}
                onChange={(e) => setPasswortWiederholt(e.target.value)}
                placeholder="••••••••"
              />
            </div>
          </div>

          <ClaudeVerbindung />
        </div>

        <div className="sticky bottom-0 z-10 -mx-4 mt-6 flex items-center gap-3 border-t bg-background/95 px-4 py-3 backdrop-blur">
          <p
            role="status"
            className={`text-sm ${geaendert ? "font-medium text-foreground" : "text-muted-foreground"}`}
          >
            {geaendert ? "Noch nicht gespeichert" : "Alles gespeichert"}
          </p>
          <button
            onClick={speichern}
            disabled={speichert}
            className="ml-auto h-10 rounded-md bg-primary px-6 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {speichert ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
            Speichern
          </button>
        </div>
      </div>
    </div>
  );
};

export default Konto;
