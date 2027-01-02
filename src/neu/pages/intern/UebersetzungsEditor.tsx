import { useEffect, useRef, useState } from "react";
import { Navigate, useParams } from "react-router-dom";
import { useRechteschranke } from "@/hooks/useRechteschranke";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Puck, type Data } from "@puckeditor/core";
import { Eye, Languages, Trash2 } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useBranding } from "@/hooks/useBranding";
import { useToast } from "@/hooks/use-toast";
import { configFuer, rechteFuer } from "@/components/sitebuilder/puckConfig";
import { WOERTERBUCH } from "@/components/sitebuilder/woerterbuch";
import { ladeSeite, LEERE_SEITE } from "@/daten/seiten";
import {
  ladeUebersetzung, loescheUebersetzung, sichereUebersetzung, sprachSchluessel, sprachstand,
} from "@/daten/sprachen";
import { invokeFunction } from "@/lib/functionError";
import { SPRACHNAMEN, ZUSATZSPRACHEN, sprachPfad, type Zusatzsprache } from "@/lib/sprachen.mjs";
import { pfadVon } from "@/lib/auffindbarkeit.mjs";
import { KOPF_STATT_PUCK, KopfAngabenGeber, type Aufgabe } from "@/neu/components/editor/EditorKopf";
import { Nachfrage } from "@/neu/components/Nachfrage";
import "@puckeditor/core/puck.css";
import { NichtDa } from "@/components/NichtDa";
import { istAbgelegt, ohneVorsilbe } from "@/lib/websiteUmstieg";
import { AufbauGeber, type Block } from "@/neu/website/aufbau";
import { bautMitNeuen } from "@/neu/website/namen";

/** Zurück zur Seitenliste – dort steht der Stand aller Sprachen. */
const ZURUECK = "/intern/verwaltung?reiter=sitepages";
const ZURUECK_ABGELEGT = "/intern/verwaltung?reiter=neuewebsite";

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
  const adresse = sprachPfad(pfadVon(ohneVorsilbe(page.slug)), sprache);
  const standWorte: Record<string, string> = {
    fehlt: "noch nicht übersetzt, hier steht das Deutsche",
    veraltet: "das Deutsche wurde seither geändert",
    maschinell: "von der Maschine übersetzt, noch nicht geprüft",
    ungeprueft: "noch nicht geprüft",
  };

  const aufgaben: Aufgabe[] = [
    ...(fassung && !istAbgelegt(page.slug) ? [{ name: "Ansehen", Zeichen: Eye, adresse }] : []),
    {
      name: maschine.isPending ? "Übersetzt …" : "Maschinell übersetzen",
      Zeichen: Languages,
      gesperrt: maschine.isPending,
      // Die Maschine überschreibt, was da ist, auch Geprüftes.
      tun: () => (fassung ? setRueckfrage("maschine") : maschine.mutate()),
    },
    ...(fassung ? [{ name: "Löschen", Zeichen: Trash2, rot: true, gesperrt: entfernen.isPending, tun: () => setRueckfrage("loeschen") }] : []),
  ];

  const felder = [
    { id: "fassung-titel", name: `Titel (${name})`, wert: titel, setze: setTitel, leer: page.title },
    { id: "fassung-suchtitel", name: "Titel bei Google", wert: suchtitel, setze: setSuchtitel, leer: page.seo_title ?? "leer = wie der Titel" },
    { id: "fassung-beschreibung", name: "Beschreibung bei Google", wert: beschreibung, setze: setBeschreibung, leer: page.seo_description ?? "leer = erster Absatz", lang: true },
  ];

  return (
    <KopfAngabenGeber
      value={{
        zurueck: istAbgelegt(page.slug) ? ZURUECK_ABGELEGT : ZURUECK,
        titel: titel || page.title,
        stand: `${name}, ${standWorte[zustand] ?? "geprüft"}`,
        felder: felder.map((f) => (
          <label key={f.id} htmlFor={f.id}>
            {f.name}
            {f.lang
              ? <textarea id={f.id} lang={sprache} rows={4} value={f.wert} onChange={(e) => f.setze(e.target.value)} placeholder={f.leer} />
              : <input id={f.id} lang={sprache} value={f.wert} onChange={(e) => f.setze(e.target.value)} placeholder={f.leer} />}
          </label>
        )),
        sichern: { name: "Sichern", gesperrt: sichern.isPending, tun: (daten) => sichern.mutate({ daten, geprueft: false }) },
        hauptknopf: { name: "Geprüft sichern", gesperrt: sichern.isPending, tun: (daten) => sichern.mutate({ daten, geprueft: true }) },
        aufgaben,
      }}
    >
      <div className="h-[calc(100vh-4rem)] flex flex-col">
        <div className="flex-1 min-h-0" lang={sprache}>
          <AufbauGeber value={{ bausteine: stand.content as Block[], mitMarken: false }}>
            <Puck
              key={lauf}
              config={configFuer(darfLayout, bautMitNeuen(page, page.content?.content ?? [], neueGilt))}
              data={stand}
              dictionary={WOERTERBUCH}
              overrides={KOPF_STATT_PUCK}
              permissions={rechteFuer(darfLayout)}
              onChange={setStand}
              onPublish={(daten) => sichern.mutate({ daten, geprueft: false })}
            />
          </AufbauGeber>
        </div>
      </div>
      {rueckfrage === "maschine" && (
        <Nachfrage
          frage="Maschinell neu übersetzen?"
          hinweis={`Die Fassung (${name}) von „${page.title}“ wird durch eine neue Übersetzung ersetzt, auch wenn sie schon geprüft war.`}
          ja="Zum Übersetzen gedrückt halten" halten
          onJa={() => { setRueckfrage(null); maschine.mutate(); }}
          onNein={() => setRueckfrage(null)}
        />
      )}
      {rueckfrage === "loeschen" && (
        <Nachfrage
          frage="Sprachfassung löschen?"
          hinweis={`Unter der Adresse der Fassung (${name}) erscheint dann wieder die deutsche Seite „${page.title}“.`}
          ja="Ja, löschen" halten
          onJa={() => { setRueckfrage(null); entfernen.mutate(); }}
          onNein={() => setRueckfrage(null)}
        />
      )}
    </KopfAngabenGeber>
  );
}
