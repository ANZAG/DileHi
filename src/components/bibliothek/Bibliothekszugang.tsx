import { useEffect } from "react";
import { Link, Navigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import SEO from "@/components/SEO";
import { Button } from "@/components/ui/button";
import { Ladekreis } from "@/components/ui/ladekreis";
import { bibliothekSchluessel } from "@/daten/bibliothek";
import type { Freigabe } from "@/daten/bibliothekFreigabe";
import { useAuth } from "@/hooks/useAuth";
import { useGastzugang } from "@/hooks/useBibliothekFreigabe";
import { useModule } from "@/hooks/useModule";
import { datumDe } from "@/lib/datum";
import { moduleOn } from "@/lib/module";
import { Huelle } from "@/neu/Huelle";

/**
 * Lässt in die Wissensbibliothek, wer angemeldet ist oder einen gültigen
 * Freigabelink geöffnet hat. Alle anderen kommen zur Anmeldung.
 */
export default function Bibliothekszugang({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const { token, freigabe, laedt, fehler, ueberholt, merke } = useGastzugang();
  const qc = useQueryClient();

  // Was der Gast geladen hat, ist weniger, als das Konto sehen darf.
  useEffect(() => {
    if (!ueberholt) return;
    merke(null);
    void qc.resetQueries({ queryKey: bibliothekSchluessel.alle });
  }, [ueberholt, merke, qc]);

  if (loading || laedt) return <Ladekreis />;
  if (user) return <Huelle>{children}</Huelle>;
  if (freigabe) return <><GastLeiste freigabe={freigabe} /><Huelle>{children}</Huelle></>;
  if (token) return fehler ? <LinkNichtGeprueft /> : <LinkBeendet />;
  return <Navigate to="/login" replace />;
}

/** Sagt dem Gast, wo er ist, wie lange der Link gilt und wie es weitergeht. */
function GastLeiste({ freigabe }: { freigabe: Freigabe }) {
  const { data: module } = useModule();
  return (
    <div className="gastleiste border-b bg-muted/50">
      <SEO title="Wissensbibliothek" noindex />
      <p className="container flex flex-wrap items-center justify-center gap-x-4 gap-y-1 px-4 py-2 text-center text-sm">
        <span>
          Du liest als Gast mit.
          {freigabe.expires_at && ` Dein Link gilt bis ${datumDe(freigabe.expires_at)}.`}
          {" "}Bitte gib die Bilder nicht weiter.
        </span>
        {moduleOn(module, "applications") && (
          <Link to="/mitglied-werden" className="font-medium underline underline-offset-2">Mitglied werden</Link>
        )}
      </p>
    </div>
  );
}

function Hinweisseite({ titel, children }: { titel: string; children: React.ReactNode }) {
  return (
    <div className="container max-w-lg px-4 py-16 text-center">
      <SEO title={titel} noindex />
      <h1 className="mb-3 font-serif text-2xl font-bold">{titel}</h1>
      {children}
    </div>
  );
}

/** Der Link ist abgelaufen, wurde beendet oder stimmt nicht. */
export function LinkBeendet() {
  return (
    <Hinweisseite titel="Dieser Link gilt nicht mehr">
      <p className="mb-6 text-muted-foreground">
        Er ist abgelaufen oder wurde beendet. Schreib uns, wenn du weiterlesen möchtest, dann bekommst du einen neuen.
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button asChild><Link to="/kontakt">Schreib uns</Link></Button>
        <Button asChild variant="outline"><Link to="/login">Als Mitglied anmelden</Link></Button>
      </div>
    </Hinweisseite>
  );
}

/** Der Server hat nicht geantwortet; ob der Link gilt, ist offen. */
export function LinkNichtGeprueft() {
  return (
    <Hinweisseite titel="Gerade nicht erreichbar">
      <p className="mb-6 text-muted-foreground">Wir konnten deinen Link nicht prüfen. Bitte versuche es gleich noch einmal.</p>
      <Button onClick={() => window.location.reload()}>Neu laden</Button>
    </Hinweisseite>
  );
}
