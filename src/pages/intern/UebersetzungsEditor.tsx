import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { useRechteschranke } from "@/hooks/useRechteschranke";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Puck, type Data } from "@puckeditor/core";
import { ArrowLeft, CheckCheck, Eye, Languages, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Rueckfrage } from "@/components/ui/rueckfrage";
import { useAuth } from "@/hooks/useAuth";
import { useBranding } from "@/hooks/useBranding";
import { useToast } from "@/hooks/use-toast";
import { configFuer, rechteFuer } from "@/components/sitebuilder/puckConfig";
import { WOERTERBUCH } from "@/components/sitebuilder/woerterbuch";
import { ladeSeite, LEERE_SEITE } from "@/daten/seiten";
import {
  ladeUebersetzung, loescheUebersetzung, sichereUebersetzung, sprachSchluessel, sprachstand, SPRACHSTAND_WORTE,
} from "@/daten/sprachen";
import { invokeFunction } from "@/lib/functionError";
import { SPRACHNAMEN, ZUSATZSPRACHEN, sprachPfad, type Zusatzsprache } from "@/lib/sprachen.mjs";
import { pfadVon } from "@/lib/auffindbarkeit.mjs";
import "@puckeditor/core/puck.css";
import { NichtDa } from "@/components/NichtDa";
import { istAbgelegt, ohneVorsilbe } from "@/lib/websiteUmstieg";
import { AufbauGeber, type Block } from "@/neu/website/aufbau";
import { bautMitNeuen } from "@/neu/website/namen";

/** Zurück zur Seitenliste – dort steht der Stand aller Sprachen. */
const ZURUECK = "/intern/verwaltung?reiter=sitepages";

/**
 * Eine Seite in einer anderen Sprache bearbeiten, mit demselben Baukasten wie
 * das Original: dieselben Bausteine, andere Worte. Es gibt keinen Entwurf –
 * Gesichertes ist online; „Geprüft“ vermerkt, dass jemand mit Sprachkenntnis
 * die Fassung gelesen hat.
 */
export default function UebersetzungsEditor() {
  const { pageId, sprache: roh } = useParams<{ pageId: string; sprache: string }>();
  const sprache = ZUSATZSPRACHEN.find((s) => s === roh);
  const { hasPermission } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const neueGilt = useBranding().website_design === "neu";

  const darfInhalt = hasPermission("site.content_edit");
  const darfLayout = hasPermission("site.layout_edit");
  const darf = darfInhalt || darfLayout;

  const { data: page, isLoading: seiteLaedt } = useQuery({
    queryKey: sprachSchluessel.original(pageId),
    queryFn: () => ladeSeite(pageId!),
    enabled: !!pageId && darf,
  });
  const { data: fassung, isLoading: fassungLaedt } = useQuery({
    queryKey: sprachSchluessel.fassung(pageId, sprache),
    queryFn: () => ladeUebersetzung(pageId!, sprache as Zusatzsprache),
    enabled: !!pageId && !!sprache && darf,
  });

  // Puck arbeitet unkontrolliert; nach einer maschinellen Übersetzung beginnt
  // es über den Zähler als `key` neu.
  const [stand, setStand] = useState<Data | null>(null);
  const [lauf, setLauf] = useState(0);
  const [titel, setTitel] = useState("");
  const [suchtitel, setSuchtitel] = useState("");
  const [beschreibung, setBeschreibung] = useState("");
  const [rueckfrage, setRueckfrage] = useState<"maschine" | "loeschen" | null>(null);

  // Nach dem eigenen Sichern nicht neu aufbauen – das nähme Auswahl und Schreibmarke weg.
  const selbstGesichert = useRef(false);

  useEffect(() => {
    if (!page || fassungLaedt) return;
    if (selbstGesichert.current) {
      selbstGesichert.current = false;
      return;
    }
    // Ohne Fassung ist das Deutsche der Ausgangspunkt.
    setStand(fassung?.content ?? page.content ?? page.entwurf ?? LEERE_SEITE);
    setTitel(fassung?.title ?? page.title);
    setSuchtitel(fassung?.seo_title ?? "");
    setBeschreibung(fassung?.seo_description ?? "");
    setLauf((n) => n + 1);
  }, [page, fassung, fassungLaedt]);

  const frisch = () => {
    queryClient.invalidateQueries({ queryKey: sprachSchluessel.fassung(pageId, sprache) });
    queryClient.invalidateQueries({ queryKey: sprachSchluessel.staende() });
    queryClient.invalidateQueries({ queryKey: sprachSchluessel.angeboten() });
    queryClient.invalidateQueries({ queryKey: sprachSchluessel.seiten() });
  };

  const sichern = useMutation({
    mutationFn: ({ daten, geprueft }: { daten: Data; geprueft: boolean }) =>
      sichereUebersetzung(pageId!, sprache as Zusatzsprache, {
        title: titel.trim() || page!.title,
        content: daten,
        seo_title: suchtitel.trim() || null,
        seo_description: beschreibung.trim() || null,
      }, geprueft, page!),
    onSuccess: (_nichts, { geprueft }) => {
      toast({ title: geprueft ? "Gesichert und als geprüft vermerkt" : istAbgelegt(page!.slug) ? "Gesichert" : "Gesichert – die Fassung ist online" });
      selbstGesichert.current = true;
      frisch();
    },
    meta: { fehler: "Nicht gesichert" },
  });

  const maschine = useMutation({
    mutationFn: () => invokeFunction("translate-page", { body: { art: "seite", pageId, sprachen: [sprache] } }),
    onSuccess: () => {
      toast({ variant: "erfolg", title: "Übersetzt", description: "Die Fassung der Maschine steht im Editor. Bitte durchsehen." });
      frisch();
    },
    // Fehlt der DeepL-Schlüssel, sagt die Funktion das – und was zu tun ist.
    meta: { fehler: "Nicht übersetzt" },
  });

  const entfernen = useMutation({
    mutationFn: () => loescheUebersetzung(pageId!, sprache as Zusatzsprache),
    onSuccess: () => {
      toast({ variant: "erfolg", title: "Sprachfassung gelöscht", description: "Unter dieser Adresse erscheint wieder die deutsche Seite." });
      frisch();
    },
    meta: { fehler: "Nicht gelöscht" },
  });

  const schranke = useRechteschranke(darf, ["site.content_edit", "site.layout_edit"]);
  if (schranke) return schranke;
  if (!sprache) return <Navigate to={ZURUECK} replace />;

  if (seiteLaedt || fassungLaedt || (page && !stand)) {
    return <p className="container py-16 text-center text-sm text-muted-foreground">Lade Seite …</p>;
  }

  if (!page || !stand) {
    return <NichtDa text="Diese Seite gibt es nicht." zurueck={ZURUECK} ziel="Zur Verwaltung" />;
  }

  const zustand = sprachstand(fassung);
  const name = SPRACHNAMEN[sprache];

  return (
    <div className="h-[calc(100vh-4rem)] flex flex-col">
      <div className="border-b bg-muted/30 px-4 py-3 space-y-2">
        <p className="text-sm">
          <strong>{name}</strong> – Sprachfassung von „{page.title}“.{" "}
          <span className="text-muted-foreground">
            Stand: {SPRACHSTAND_WORTE[zustand]}.{" "}
            {zustand === "fehlt" && "Im Editor steht das Deutsche als Ausgangspunkt; online geht die Fassung mit dem ersten Sichern."}
            {zustand === "veraltet" && "Das Deutsche wurde seither geändert. Vergleichen, anpassen und neu sichern – oder neu übersetzen lassen."}
            {zustand !== "fehlt" && zustand !== "veraltet" && "Was hier gesichert wird, ist sofort online; einen Entwurf gibt es für Sprachfassungen nicht."}
          </span>
        </p>
        <div className="grid gap-2 md:grid-cols-3">
          <div>
            <Label htmlFor="fassung-titel" className="text-xs">Titel ({name})</Label>
            <Input id="fassung-titel" lang={sprache} value={titel} onChange={(e) => setTitel(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="fassung-suchtitel" className="text-xs">Titel in der Trefferliste</Label>
            <Input id="fassung-suchtitel" lang={sprache} value={suchtitel} onChange={(e) => setSuchtitel(e.target.value)} placeholder={page.seo_title ?? "leer = nach Muster"} />
          </div>
          <div>
            <Label htmlFor="fassung-beschreibung" className="text-xs">Beschreibung für Suchmaschinen</Label>
            <Input id="fassung-beschreibung" lang={sprache} value={beschreibung} onChange={(e) => setBeschreibung(e.target.value)} placeholder={page.seo_description ?? "leer = erster Absatz"} />
          </div>
        </div>
        {rueckfrage === "maschine" && (
          <Rueckfrage
            className="rounded-lg border bg-card p-3"
            frage={`Fassung (${name}) von „${page.title}“ maschinell neu übersetzen?`}
            hinweis="Die vorhandene Fassung wird durch eine neue maschinelle Übersetzung des Deutschen ersetzt – auch, was schon geprüft war."
            bestaetigen="Ja, neu übersetzen"
            onBestaetigen={() => { setRueckfrage(null); maschine.mutate(); }}
            onAbbrechen={() => setRueckfrage(null)}
          />
        )}
        {rueckfrage === "loeschen" && (
          <Rueckfrage
            className="rounded-lg border bg-card p-3"
            frage={`Sprachfassung (${name}) von „${page.title}“ löschen?`}
            hinweis="Unter ihrer Adresse erscheint dann wieder die deutsche Seite."
            onBestaetigen={() => { setRueckfrage(null); entfernen.mutate(); }}
            onAbbrechen={() => setRueckfrage(null)}
          />
        )}
      </div>
      <div className="flex-1 min-h-0" lang={sprache}>
        <AufbauGeber value={{ bausteine: stand.content as Block[], mitMarken: false }}>
          <Puck
            key={lauf}
            config={configFuer(darfLayout, bautMitNeuen(page, page.content?.content ?? [], neueGilt))}
            data={stand}
            dictionary={WOERTERBUCH}
            permissions={rechteFuer(darfLayout)}
            headerTitle={`${titel} (${sprache.toUpperCase()})`}
            headerPath={sprachPfad(pfadVon(ohneVorsilbe(page.slug)), sprache)}
            onChange={setStand}
            onPublish={(daten) => sichern.mutate({ daten, geprueft: false })}
            renderHeaderActions={({ state }) => (
              <div className="flex items-center gap-2">
                <Button variant="ghost" size="sm" asChild>
                  <Link to={ZURUECK}><ArrowLeft size={15} className="mr-1" /> Zurück</Link>
                </Button>

                <Button
                  variant="outline" size="sm"
                  disabled={maschine.isPending}
                  aria-expanded={fassung ? rueckfrage === "maschine" : undefined}
                  onClick={() => {
                    // Die Maschine überschreibt, was da ist – auch Geprüftes.
                    if (fassung) setRueckfrage(rueckfrage === "maschine" ? null : "maschine");
                    else maschine.mutate();
                  }}
                >
                  <Languages size={15} className="mr-1" />
                  {maschine.isPending ? "Übersetzt …" : "Maschinell übersetzen"}
                </Button>

                <Button
                  variant="outline" size="sm"
                  disabled={sichern.isPending}
                  onClick={() => sichern.mutate({ daten: state.data as Data, geprueft: false })}
                >
                  <Save size={15} className="mr-1" /> Sichern
                </Button>

                <Button
                  size="sm"
                  disabled={sichern.isPending}
                  onClick={() => sichern.mutate({ daten: state.data as Data, geprueft: true })}
                >
                  <CheckCheck size={15} className="mr-1" /> Sichern und als geprüft vermerken
                </Button>

                {fassung && (
                  <Button variant="ghost" size="sm" asChild>
                    <a href={sprachPfad(pfadVon(ohneVorsilbe(page.slug)), sprache)} target="_blank" rel="noreferrer">
                      <Eye size={15} className="mr-1" /> Ansehen
                    </a>
                  </Button>
                )}

                {fassung && (
                  <Button
                    variant="ghost" size="sm" className="text-muted-foreground"
                    disabled={entfernen.isPending}
                    aria-expanded={rueckfrage === "loeschen"}
                    onClick={() => setRueckfrage(rueckfrage === "loeschen" ? null : "loeschen")}
                  >
                    <Trash2 size={15} className="mr-1" /> Löschen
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
