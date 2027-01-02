import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, Languages, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import HalteKnopf from "@/components/ui/HalteKnopf";
import { useAuth } from "@/hooks/useAuth";
import { useBranding } from "@/hooks/useBranding";
import { useToast } from "@/hooks/use-toast";
import { ladeAbgelegteSeiten, ladeSeiten, schalteWebsiteUm, type SitePage, type Websitefassung } from "@/daten/seiten";
import { ladeSprachstaende, sprachSchluessel, sprachstand } from "@/daten/sprachen";
import { websiteSchluessel } from "@/daten/website";
import { invokeFunction } from "@/lib/functionError";
import { ZUSATZSPRACHEN } from "@/lib/sprachen.mjs";
import { ohneVorsilbe, VORSILBE_NEU } from "@/lib/websiteUmstieg";
import { schalteVorschau } from "@/lib/websiteVorschau";
import { zaehleUngelesen } from "@/neu/website/ungelesen";
import SprachfassungenZeile from "./SprachfassungenZeile";

/**
 * Die neue Website ansehen, bevor Besucher sie sehen, sie freischalten und bei
 * Bedarf wieder zur bisherigen zurückkehren.
 */
export default function NeueWebsiteAdmin() {
  const { hasPermission } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const online = useBranding().website_design === "neu";
  const [fragen, setFragen] = useState(false);
  const darfUmschalten = hasPermission("site.layout_edit");
  const darfBearbeiten = darfUmschalten || hasPermission("site.content_edit");

  const { data: abgelegt = [], isLoading } = useQuery({ queryKey: websiteSchluessel.abgelegteSeiten(), queryFn: ladeAbgelegteSeiten });
  const { data: geltend = [] } = useQuery({ queryKey: websiteSchluessel.seiten(), queryFn: ladeSeiten });
  const { data: staende = [] } = useQuery({ queryKey: sprachSchluessel.staende(), queryFn: ladeSprachstaende });

  const istStart = (s: SitePage) => ohneVorsilbe(s.slug) === "startseite";
  const seiten = (online ? geltend.filter((s) => s.design === "neu") : abgelegt.filter((s) => s.slug.startsWith(VORSILBE_NEU)))
    .sort((a, b) => Number(istStart(b)) - Number(istStart(a)));
  const ersetzt = new Set(seiten.map((s) => ohneVorsilbe(s.slug)));
  const bleiben = online ? [] : geltend.filter((s) => s.is_published && !ersetzt.has(s.slug));
  const bereit = seiten.some(istStart);
  const ungelesen = seiten.reduce((n, s) => n + zaehleUngelesen(s.content), 0);
  const zuUebersetzen = seiten
    .map((s) => ({
      id: s.id,
      sprachen: ZUSATZSPRACHEN.filter((l) => ["fehlt", "veraltet"].includes(sprachstand(staende.find((z) => z.page_id === s.id && z.lang === l)))),
    }))
    .filter((s) => s.sprachen.length > 0);

  const umschalten = useMutation({
    mutationFn: (fassung: Websitefassung) => schalteWebsiteUm(fassung),
    onSuccess: (_, fassung) => {
      setFragen(false);
      toast({
        variant: "erfolg",
        title: fassung === "neu" ? "Die neue Website ist online" : "Die bisherige Website ist wieder online",
        description: "Suchmaschinen sehen die Umstellung in etwa zehn Minuten.",
      });
      // Seiten, Bilder, Menü und Gestaltung wechseln zugleich.
      queryClient.invalidateQueries();
    },
    meta: { fehler: "Nicht umgeschaltet" },
  });

  const uebersetzen = useMutation({
    mutationFn: async () => {
      for (const { id, sprachen } of zuUebersetzen) {
        await invokeFunction("translate-page", { body: { art: "seite", pageId: id, sprachen, nurGeaendertes: true } });
      }
    },
    onSuccess: () => toast({ variant: "erfolg", title: "Übersetzt", description: "Lies die geänderten Stellen am besten einmal gegen." }),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: sprachSchluessel.staende() });
      queryClient.invalidateQueries({ queryKey: sprachSchluessel.seiten() });
    },
    meta: { fehler: "Nicht alles übersetzt" },
  });

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <p className="max-w-prose">
          {online
            ? "Die neue Website ist für alle online. Die bisherige liegt unverändert bereit, falls du zurück möchtest."
            : "Besucher sehen noch die bisherige Website. Die neue ist fertig vorbereitet. Die Vorschau zeigt sie dir auf diesem Gerät, bis du sie beendest."}
        </p>
        <div className="flex flex-wrap gap-2">
          {!online && (
            <Button onClick={() => schalteVorschau(true, "/")} disabled={!bereit}>
              <Eye size={16} className="mr-1.5" /> Vorschau ansehen
            </Button>
          )}
          {darfBearbeiten && zuUebersetzen.length > 0 && (
            <Button variant="outline" disabled={uebersetzen.isPending} onClick={() => uebersetzen.mutate()}>
              <Languages size={16} className="mr-1.5" /> {uebersetzen.isPending ? "Übersetzt …" : "Übersetzungen nachziehen"}
            </Button>
          )}
          {darfUmschalten && !fragen && (
            <Button variant="outline" disabled={!online && !bereit} onClick={() => setFragen(true)}>
              {online ? "Zur bisherigen Website zurück" : "Für alle freischalten"}
            </Button>
          )}
        </div>
        {fragen && (
          <div className="rounded-lg border bg-card p-4 space-y-3" role="group" aria-label={online ? "Zurückschalten" : "Freischalten"}>
            <p className="font-medium">{online ? "Wieder die bisherige Website zeigen?" : "Die neue Website für alle freischalten?"}</p>
            <p className="text-sm text-muted-foreground max-w-prose">
              {online
                ? "Die neue verschwindet für Besucher und liegt wieder als Vorschau bereit. Es geht nichts verloren."
                : `Besucher sehen sie dann sofort.${ungelesen > 0 ? ` ${ungelesen === 1 ? "Ein Text ist" : `${ungelesen} Texte sind`} noch als ungelesen markiert.` : ""} Du kannst jederzeit zur bisherigen zurück.`}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="ghost" onClick={() => setFragen(false)}>Abbrechen</Button>
              <HalteKnopf
                was={online ? "Zurückschalten" : "Freischalten"}
                disabled={umschalten.isPending}
                onGehalten={() => umschalten.mutate(online ? "bisher" : "neu")}
              />
            </div>
          </div>
        )}
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Lade Seiten …</p>
      ) : seiten.length === 0 ? (
        <p className="text-sm text-muted-foreground">Für die neue Website ist noch keine Seite vorbereitet.</p>
      ) : (
        <ul className="divide-y rounded-lg border bg-card overflow-hidden">
          {seiten.map((s) => {
            const offen = zaehleUngelesen(s.content);
            return (
              <li key={s.id} className="flex items-center gap-3 p-3">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-sm break-words">{s.title}</span>
                  <span className="block text-xs text-muted-foreground break-words">
                    /{ohneVorsilbe(s.slug).replace(/^startseite$/, "")}
                    {offen > 0 && ` · ${offen === 1 ? "1 Text" : `${offen} Texte`} noch ungelesen`}
                  </span>
                  {darfBearbeiten && <SprachfassungenZeile seitenId={s.id} staende={staende} />}
                </span>
                {darfBearbeiten && (
                  <Button variant="outline" size="sm" asChild>
                    <Link to={`/intern/seiten/${s.id}`} aria-label={`„${s.title}“ bearbeiten`}>
                      <Pencil size={14} className="mr-1" /> <span>Bearbeiten</span>
                    </Link>
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {bleiben.length > 0 && seiten.length > 0 && (
        <p className="text-sm text-muted-foreground max-w-prose">
          Nur im Aussehen ändern sich: {bleiben.map((s) => s.title).join(", ")}, dazu Kontakt und Mitgliedsantrag.
        </p>
      )}
    </div>
  );
}
