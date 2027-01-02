import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useRechteschranke } from "@/hooks/useRechteschranke";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { websiteSchluessel } from "@/daten/website";
import { Puck, type Data } from "@puckeditor/core";
import { ArrowLeft, Eye, EyeOff, Globe, History, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Rueckfrage } from "@/components/ui/rueckfrage";
import { NeuHier } from "@/components/onboarding/NeuHier";
import { useAuth } from "@/hooks/useAuth";
import { useBranding } from "@/hooks/useBranding";
import { useToast } from "@/hooks/use-toast";
import { configFuer, rechteFuer } from "@/components/sitebuilder/puckConfig";
import { WOERTERBUCH } from "@/components/sitebuilder/woerterbuch";
import { BausteinKarte } from "@/components/sitebuilder/BausteinKarte";
import { FruehereFassungen } from "@/components/sitebuilder/FruehereFassungen";
import {
  ladeSeite, LEERE_SEITE, veroeffentlicheSeite, sichereEntwurf, nimmSeiteZurueck,
} from "@/daten/seiten";
import "@puckeditor/core/puck.css";
import { NichtDa } from "@/components/NichtDa";
import { istAbgelegt } from "@/lib/websiteUmstieg";
import { AufbauGeber, type Block } from "@/neu/website/aufbau";
import { bautMitNeuen } from "@/neu/website/namen";

// Zurück zur Seitenliste der Verwaltung, nicht zu den Mitgliedern.
const ZURUECK = "/intern/verwaltung?reiter=sitepages";

// In der Bausteinleiste zu jedem Baustein eine Skizze und ein Satz. Als
// Konstante, damit Puck die Leiste nicht bei jeder Eingabe neu aufbaut.
const UEBERSCHREIBUNGEN = { drawerItem: BausteinKarte };

/**
 * Der Seiteneditor für die öffentlichen Seiten. Wer nur Inhalte pflegen darf,
 * kann Texte und Bilder ändern, aber nichts verschieben, einfügen oder löschen;
 * das regelt Puck selbst über die Rechte.
 */
export default function SeitenEditor() {
  const { pageId } = useParams<{ pageId: string }>();
  const { hasPermission } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const neueGilt = useBranding().website_design === "neu";

  const darfInhalt = hasPermission("site.content_edit");
  const darfLayout = hasPermission("site.layout_edit");

  const { data: page, isLoading } = useQuery({
    queryKey: websiteSchluessel.seite(pageId),
    queryFn: () => ladeSeite(pageId!),
    enabled: !!pageId,
  });

  const abgelegt = istAbgelegt(page?.slug ?? "");

  // Puck arbeitet unkontrolliert; der Stand wird hier nur zum Speichern mitgehalten.
  const [stand, setStand] = useState<Data | null>(null);
  const [zurueckziehenFragen, setZurueckziehenFragen] = useState(false);
  const [fassungenOffen, setFassungenOffen] = useState(false);
  // Puck liest `data` nur beim Einhängen; ein neuer Schlüssel lädt eine
  // zurückgeholte Fassung in den Editor.
  const [puckSchluessel, setPuckSchluessel] = useState(0);
  useEffect(() => {
    if (page) setStand(page.entwurf ?? page.content ?? LEERE_SEITE);
  }, [page]);

  const entwurf = useMutation({
    mutationFn: (daten: Data) => sichereEntwurf(pageId!, daten),
    onSuccess: () => toast({ variant: "erfolg", title: "Entwurf gesichert" }),
    meta: { fehler: "Nicht gesichert" },
  });

  const fassungUebernehmen = useMutation({
    mutationFn: async (daten: Data) => {
      await sichereEntwurf(pageId!, daten);
      return daten;
    },
    onSuccess: (daten) => {
      setStand(daten);
      setPuckSchluessel((k) => k + 1);
      setFassungenOffen(false);
      toast({ variant: "erfolg", title: "Als Entwurf übernommen" });
    },
    meta: { fehler: "Nicht übernommen" },
  });

  const veroeffentlichen = useMutation({
    mutationFn: (daten: Data) => veroeffentlicheSeite(pageId!, daten, abgelegt),
    onSuccess: () => {
      toast({ variant: "erfolg", title: abgelegt ? "Übernommen" : "Seite ist online" });
      queryClient.invalidateQueries({ queryKey: websiteSchluessel.abgelegteSeiten() });
      queryClient.invalidateQueries({ queryKey: websiteSchluessel.seite(pageId) });
      queryClient.invalidateQueries({ queryKey: websiteSchluessel.seiten() });
      queryClient.invalidateQueries({ queryKey: websiteSchluessel.fassungen(pageId!) });
    },
    meta: { fehler: abgelegt ? "Nicht übernommen" : "Nicht veröffentlicht" },
  });

  const zurueckziehen = useMutation({
    mutationFn: () => nimmSeiteZurueck(pageId!),
    onSuccess: () => {
      toast({ title: "Seite ist nicht mehr öffentlich" });
      queryClient.invalidateQueries({ queryKey: websiteSchluessel.seite(pageId) });
    },
  });

  const schranke = useRechteschranke(darfInhalt || darfLayout, ["site.content_edit", "site.layout_edit"]);
  if (schranke) return schranke;

  if (isLoading || !stand) {
    return <p className="container py-16 text-center text-sm text-muted-foreground">Lade Seite …</p>;
  }

  if (!page) {
    return <NichtDa text="Diese Seite gibt es nicht." zurueck={ZURUECK} ziel="Zur Verwaltung" />;
  }

  return (
    // Ohne die Spalte rutschte Puck unter den Bildschirmrand, sobald der Streifen da ist.
    <div className="h-[calc(100vh-4rem)] flex flex-col">
      <div className="px-4 pt-4 empty:hidden">
        <NeuHier
          tour="seiten"
          text="Zum ersten Mal im Baukasten? Kurz gezeigt, wie eine Seite entsteht."
        />
        {zurueckziehenFragen && (
          <Rueckfrage
            className="rounded-lg border bg-card p-3"
            frage={`„${page.title}“ zurückziehen?`}
            hinweis="Die Seite ist dann für Besucher nicht mehr erreichbar."
            bestaetigen="Ja, zurückziehen"
            beschaeftigt={zurueckziehen.isPending}
            onBestaetigen={() => { setZurueckziehenFragen(false); zurueckziehen.mutate(); }}
            onAbbrechen={() => setZurueckziehenFragen(false)}
          />
        )}
        {fassungenOffen && (
          <FruehereFassungen
            seite={page}
            beschaeftigt={fassungUebernehmen.isPending}
            onUebernehmen={(inhalt) => fassungUebernehmen.mutate(inhalt)}
            onSchliessen={() => setFassungenOffen(false)}
          />
        )}
      </div>
      <div className="flex-1 min-h-0">
      <AufbauGeber value={{ bausteine: stand.content as Block[], mitMarken: true }}>
      <Puck
        key={puckSchluessel}
        config={configFuer(darfLayout, bautMitNeuen(page, stand.content, neueGilt))}
        data={stand}
        dictionary={WOERTERBUCH}
        overrides={UEBERSCHREIBUNGEN}
        permissions={rechteFuer(darfLayout)}
        headerTitle={page.title}
        headerPath={`/${page.slug}`}
        onChange={setStand}
        onPublish={(daten) => veroeffentlichen.mutate(daten)}
        // Eigener Kopf, weil Puck sonst nur „Publish“ bietet und sich kein
        // Entwurf sichern ließe, ohne gleich online zu gehen.
        renderHeaderActions={({ state }) => (
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" asChild>
              <Link to={ZURUECK}>
                <ArrowLeft size={15} className="mr-1" /> Zurück
              </Link>
            </Button>

            <Button
              data-tour="knopf-entwurf"
              variant="outline"
              size="sm"
              disabled={entwurf.isPending}
              onClick={() => entwurf.mutate(state.data as Data)}
            >
              <Save size={15} className="mr-1" /> Entwurf sichern
            </Button>

            {/* Der eigene Kopf ersetzt Pucks „Publish“; deshalb steht der Knopf hier. */}
            <Button
              data-tour="knopf-veroeffentlichen"
              size="sm"
              disabled={veroeffentlichen.isPending}
              onClick={() => veroeffentlichen.mutate(state.data as Data)}
            >
              <Globe size={15} className="mr-1" />
              {abgelegt ? "Übernehmen" : page.is_published ? "Änderungen veröffentlichen" : "Veröffentlichen"}
            </Button>

            <Button
              variant="ghost"
              size="sm"
              className="text-muted-foreground"
              aria-expanded={fassungenOffen}
              onClick={() => setFassungenOffen(!fassungenOffen)}
            >
              <History size={15} className="mr-1" /> Frühere Fassungen
            </Button>

            {page.is_published && darfLayout && (
              <Button
                variant="ghost"
                size="sm"
                className="text-muted-foreground"
                disabled={zurueckziehen.isPending}
                aria-expanded={zurueckziehenFragen}
                onClick={() => setZurueckziehenFragen(!zurueckziehenFragen)}
              >
                <EyeOff size={15} className="mr-1" /> Zurückziehen
              </Button>
            )}

            {page.is_published && (
              <Button variant="ghost" size="sm" asChild>
                <a href={`/${page.slug}`} target="_blank" rel="noreferrer">
                  <Eye size={15} className="mr-1" /> Ansehen
                </a>
              </Button>
            )}
          </div>
        )}
      />
      </AufbauGeber>
      </div>
    </div>
  );
}
