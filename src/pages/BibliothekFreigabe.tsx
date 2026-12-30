import { useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import SEO from "@/components/SEO";
import { LinkBeendet, LinkNichtGeprueft } from "@/components/bibliothek/Bibliothekszugang";
import { Ladekreis } from "@/components/ui/ladekreis";
import { bibliothekSchluessel } from "@/daten/bibliothek";
import { useAuth } from "@/hooks/useAuth";
import { useFreigabe, useGastzugang } from "@/hooks/useBibliothekFreigabe";

/**
 * Die Adresse eines Freigabelinks. Prüft ihn, merkt ihn sich für den Gast und
 * öffnet die Bibliothek oder den freigegebenen Band. Der Schlüssel steht danach
 * nicht mehr in der Adresszeile.
 */
export default function BibliothekFreigabe() {
  const { token = null } = useParams();
  const { user, loading } = useAuth();
  const { merke } = useGastzugang();
  const { data: freigabe, isLoading, isError } = useFreigabe(token);
  const navigate = useNavigate();
  const qc = useQueryClient();

  useEffect(() => {
    if (loading || !freigabe) return;
    if (!user) {
      merke(token);
      // Ein früherer Link galt vielleicht für einen anderen Band.
      qc.removeQueries({ queryKey: bibliothekSchluessel.alle });
    }
    navigate(["/intern/bibliothek", freigabe.presentation_id].filter(Boolean).join("/"), { replace: true });
  }, [loading, user, freigabe, token, merke, qc, navigate]);

  if (isError) return <LinkNichtGeprueft />;
  if (!isLoading && !freigabe) return <LinkBeendet />;
  return (
    <>
      <SEO title="Wissensbibliothek" description="Was wir über unsere Darstellungen herausgefunden haben." noindex />
      <Ladekreis />
    </>
  );
}
