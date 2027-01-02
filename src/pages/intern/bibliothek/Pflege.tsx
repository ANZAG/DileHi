import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, CloudDownload, ImageOff, Loader2, PlugZap, Trash2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { VerlassenSchutz } from "@/components/ui/verlassenSchutz";
import { useToast } from "@/hooks/use-toast";
import { useWachBleiben } from "@/components/scan/useWachBleiben";
import { Rahmen, StatusAbzeichen } from "@/components/bibliothek/Bausteine";
import {
  useBibliotheksrechte, useBilder, useDarstellungen, useKapitel, useKarten, useQuellen, useSeiten, useTafeln, useThemen,
  useVerweise,
} from "@/hooks/useBibliothek";
import {
  ENTWURFSORDNER, REIHENFOLGE, bilderVerzeichnen, istModell, nichtMehrImOrdner, ordnerLesen, warnungen, type Art, type Meldung,
} from "@/lib/bibliothekDateien";
import { eintraegeEinspielen, ordnerHolen, type Scan } from "@/lib/bibliothekEinlesen";
import { kartenZahl, themenDerKarte, type Bild } from "@/lib/bibliothek";
import { invokeFunction } from "@/lib/functionError";
import { inStuecken } from "@/lib/alleZeilen";
import {
  bibliothekSchluessel, ladeAblage, ladeVerlauf, loescheEintrag, speichereAblage, spieleEintraegeEin,
  stosseVorschaubilderAn, trageBilderAus, verzeichneBilder,
} from "@/daten/bibliothek";
import { zeitpunktDe } from "@/lib/datum";

const ART_LABEL: Record<Art, string> = {
  darstellung: "Darstellungen", seite: "Seiten", quelle: "Quellen", bild: "Bildtafeln", thema: "Themenseiten",
  karte: "Karten", kapitel: "Kapitel",
};

interface Ergebnis {
  gefunden: string;
  eingespielt: number;
  bilder: number;
  bilderEntfernt: number;
  fehler: Meldung[];
  hinweise: Meldung[];
  veraltet: { art: Art; id: string }[];
}

/**
 * Pflege der Bibliothek.
 *
 * Gepflegt wird im Ordner in SharePoint, synchronisiert auf den eigenen
 * Rechner: Karten schreiben, Ausschnitte ablegen. Hier wird er eingelesen.
 * Markdown geht durch library_import_batch() – dieselben Prüfungen wie beim
 * Einpflegen per SQL –, Bilder werden nur verzeichnet; sie bleiben in
 * SharePoint.
 *
 * Neues kommt dazu, Geändertes wird ersetzt. Was im Ordner fehlt, bleibt
 * stehen, bis jemand es hier ausdrücklich entfernt.
 *
 * @param eingebettet In der Verwaltung als Reiter: ohne eigenen Seitenkopf.
 */
export default function BibliothekPflege({ eingebettet = false }: { eingebettet?: boolean }) {
  const { pflegen } = useBibliotheksrechte();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [laeuft, setLaeuft] = useState(false);
  const [schritt, setSchritt] = useState({ fertig: 0, gesamt: 0, was: "" });
  const [ergebnis, setErgebnis] = useState<Ergebnis | null>(null);
  const [entwuerfe, setEntwuerfe] = useState(false);
  useWachBleiben(laeuft);

  const { data: karten = [] } = useKarten();
  const { data: quellen = [] } = useQuellen();
  const { data: tafeln = [] } = useTafeln();
  const { data: darstellungen = [] } = useDarstellungen();
  const { data: seiten = [] } = useSeiten();
  const { data: themen = [] } = useThemen();
  const { data: kapitel = [] } = useKapitel();
  const { data: verweise = [] } = useVerweise();
  const { data: bilder = new Map<string, Bild>() } = useBilder();
  const { data: verlauf = [] } = useQuery({
    queryKey: bibliothekSchluessel.verlauf(),
    enabled: pflegen,
    queryFn: ladeVerlauf,
  });

  const fehlendeBilder = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const v of verweise) {
      for (const p of [v.pointer_image, v.page_image]) {
        // Mehrere Fundstellen einer Karte können auf dasselbe Bild zeigen.
        if (p && !bilder.has(p) && !m.get(v.card_id)?.includes(p)) m.set(v.card_id, [...(m.get(v.card_id) ?? []), p]);
      }
    }
    return m;
  }, [verweise, bilder]);
  const offen = karten.filter((k) => k.status !== "checked");
  const ohneKurzantwort = themen.filter((t) => !t.summary);
  // Eine Karte, die auf keiner Themenseite vorkommt, findet niemand, der über
  // die Kapitel kommt – nur die Suche.
  const verwaist = useMemo(
    () => themen.length ? karten.filter((k) => !themenDerKarte(k, themen).length) : [],
    [karten, themen]
  );

  const einlesen = async () => {
    setLaeuft(true);
    setErgebnis(null);
    try {
      setSchritt({ fertig: 0, gesamt: 0, was: "Ordner wird gelesen …" });
      const files = await ordnerHolen(
        (teilweise) => invokeFunction<Scan>("library-files", { body: { action: "scan", entwuerfe, teilweise } }),
        (fertig, gesamt) => setSchritt({ fertig, gesamt, was: `${fertig} von ${gesamt} Texten geladen …` }),
      );
      const { eintraege, bilder: zeilen, fehler, uebergangen } = ordnerLesen(files, { entwuerfe });
      const modelle = zeilen.filter((b) => istModell(b.path));
      const nurBilder = zeilen.filter((b) => !istModell(b.path));
      const hinweise = warnungen(eintraege, {
        karten: karten.map((k) => k.id),
        tafeln: tafeln.map((t) => t.id),
        themen: themen.map((t) => t.id),
        darstellungen,
        bilder: nurBilder.map((b) => b.path),
        modelle,
      });
      const lesefehler = fehler.length;
      const zaehlen = (art: Art) => eintraege.filter((e) => e.art === art).length;
      const gefunden = [
        ...REIHENFOLGE.filter(zaehlen).map((a) => `${zaehlen(a)} ${ART_LABEL[a]}`),
        `${nurBilder.length} Bilder`,
        ...(modelle.length ? [`${modelle.length} 3D-Modelle`] : []),
        ...(uebergangen ? [`${uebergangen} andere Dateien übergangen`] : []),
      ].join(", ");

      const { eingespielt, fehler: abgelehnt } = await eintraegeEinspielen(eintraege, spieleEintraegeEin, (fertig, gesamt) =>
        setSchritt({ fertig, gesamt, was: `${fertig} von ${gesamt} Einträgen übernommen …` }));
      fehler.push(...abgelehnt);

      setSchritt({ fertig: 1, gesamt: 1, was: "Bilder werden verzeichnet …" });
      const { verzeichnet, fehler: bildfehler } = await bilderVerzeichnen(zeilen, verzeichneBilder);
      fehler.push(...bildfehler);
      void stosseVorschaubilderAn();
      const imOrdner = new Set(zeilen.map((z) => z.path));
      const weg = [...bilder.keys()].filter((p) => !imOrdner.has(p));
      // In Stücken: Die Pfade stehen in der Adresse der Anfrage.
      for (const stueck of inStuecken(weg, 100)) {
        try {
          await trageBilderAus(stueck);
        } catch (err) {
          fehler.push({ datei: "bilder/", meldung: `Austragen nicht mehr vorhandener Bilder: ${(err as Error).message}` });
        }
      }

      // Ist eine Datei nicht lesbar, kennen wir ihre Kennung nicht – dann
      // sähe ihr Eintrag aus wie gelöscht. Also erst gar nichts anbieten.
      const veraltet = lesefehler ? [] : nichtMehrImOrdner(eintraege, {
        darstellung: darstellungen.map((d) => d.id),
        seite: seiten.map((s) => s.slug),
        quelle: quellen.map((q) => q.id),
        bild: tafeln.map((t) => t.id),
        thema: themen.map((t) => t.id),
        karte: karten.map((k) => k.id),
        kapitel: kapitel.map((k) => k.id),
      });

      setErgebnis({ gefunden, eingespielt, bilder: verzeichnet, bilderEntfernt: weg.length, fehler, hinweise, veraltet });
    } catch (e) {
      toast({ title: "Einlesen fehlgeschlagen", description: (e as Error).message, variant: "destructive" });
    } finally {
      setLaeuft(false);
      qc.invalidateQueries({ queryKey: bibliothekSchluessel.alle });
    }
  };

  /** Rückwärts entfernen: erst Karten, dann was sie zitieren. */
  const entfernen = async (liste: { art: Art; id: string }[]) => {
    const fehler: Meldung[] = [];
    for (const v of [...liste].sort((a, b) => REIHENFOLGE.indexOf(b.art) - REIHENFOLGE.indexOf(a.art))) {
      try {
        await loescheEintrag(v.art, v.id);
      } catch (err) {
        fehler.push({ datei: v.id, meldung: (err as Error).message });
      }
    }
    qc.invalidateQueries({ queryKey: bibliothekSchluessel.alle });
    setErgebnis((e) => e && { ...e, veraltet: e.veraltet.filter((v) => fehler.some((f) => f.datei === v.id)), fehler: [...e.fehler, ...fehler] });
    if (!fehler.length) toast({ variant: "erfolg", title: `${liste.length} Einträge entfernt` });
  };

  const krumen = [{ label: "Wissensbibliothek", to: "/intern/bibliothek" }, { label: "Pflege" }];
  const huelle = (titel: string, untertitel: string | undefined, inhalt: ReactNode) =>
    eingebettet ? (
      <>
        {untertitel && <p className="mb-4 text-sm text-muted-foreground">{untertitel}</p>}
        {inhalt}
      </>
    ) : (
      <Rahmen krumen={krumen} titel={titel} untertitel={untertitel}>{inhalt}</Rahmen>
    );

  if (!pflegen) {
    return huelle("Pflege", undefined,
      <p className="text-muted-foreground">Dafür braucht es das Recht „Wissensbibliothek pflegen“.</p>,
    );
  }

  return huelle("Pflege der Wissensbibliothek", "Gepflegt wird im Ordner in SharePoint. Hier wird er eingelesen.", <>
      <section className="mb-6 rounded-lg border bg-card p-4 space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={einlesen} disabled={laeuft}>
            {laeuft ? <Loader2 size={16} className="mr-1.5 animate-spin" /> : <CloudDownload size={16} className="mr-1.5" />}
            Aus SharePoint einlesen
          </Button>
          <p className="text-sm text-muted-foreground">
            Neues kommt dazu, Geändertes wird ersetzt, Unverändertes bleibt, wie es ist.
          </p>
        </div>
        <div className="flex items-start gap-2">
          <Checkbox id="entwuerfe" checked={entwuerfe} onCheckedChange={(v) => setEntwuerfe(v === true)} disabled={laeuft} />
          <Label htmlFor="entwuerfe" className="text-sm font-normal leading-snug">
            Entwürfe aus <code>{ENTWURFSORDNER}</code> mit einlesen, als wären sie in <code>themen/</code> – zum Ansehen
            vor der Freigabe. Beim nächsten normalen Einlesen erscheinen sie unter „nicht mehr im Ordner“.
          </Label>
        </div>

        <VerlassenSchutz
          aktiv={laeuft}
          frage="Das Einlesen läuft noch. Seite trotzdem verlassen?"
          hinweis="Dann können Bilder fehlen, und du siehst nicht, was nicht übernommen wurde."
          className="rounded-lg border bg-card p-3"
        />

        {laeuft && (
          <div className="space-y-1">
            <Progress value={schritt.gesamt ? (schritt.fertig / schritt.gesamt) * 100 : 5} />
            <p className="text-xs text-muted-foreground truncate">{schritt.was}</p>
          </div>
        )}

        {ergebnis && (
          <div className="rounded border p-3 space-y-2" role="status">
            <p className="text-sm text-muted-foreground">Im Ordner: {ergebnis.gefunden}.</p>
            <p className="flex items-center gap-2 text-sm">
              {ergebnis.fehler.length ? <AlertTriangle size={16} className="text-amber-600" /> : <CheckCircle2 size={16} className="text-green-600" />}
              {ergebnis.eingespielt} Einträge eingelesen, {ergebnis.bilder} Bilder und 3D-Modelle verzeichnet
              {ergebnis.bilderEntfernt > 0 && `, ${ergebnis.bilderEntfernt} nicht mehr vorhandene ausgetragen`}.
            </p>
            <FehlerListe fehler={ergebnis.fehler} titel="Nicht übernommen" />
            {ergebnis.hinweise.length > 0 && (
              <details className="rounded border border-amber-200 bg-amber-50 p-2 text-sm text-amber-900" open={ergebnis.hinweise.length <= 12}>
                <summary className="font-medium cursor-pointer">Hinweise ({ergebnis.hinweise.length}) – eingelesen, aber bitte ansehen</summary>
                <ul className="mt-1 space-y-1">
                  {ergebnis.hinweise.map((f, i) => (
                    <li key={i}><span className="font-mono text-xs">{f.datei}</span>: {f.meldung}</li>
                  ))}
                </ul>
              </details>
            )}
            {ergebnis.veraltet.length > 0 && (
              <div className="rounded border border-amber-200 bg-amber-50 p-2 text-sm text-amber-900 space-y-2">
                <p className="font-medium">Nicht mehr im Ordner ({ergebnis.veraltet.length})</p>
                <p>Gelöscht, umbenannt – oder nur noch nicht synchronisiert. Erst entfernen, wenn das sicher ist.</p>
                <ul className="font-mono text-xs">
                  {ergebnis.veraltet.map((v) => <li key={`${v.art}-${v.id}`}>{ART_LABEL[v.art]}: {v.id}</li>)}
                </ul>
                <Button size="sm" variant="outline" onClick={() => entfernen(ergebnis.veraltet)}>
                  <Trash2 size={14} className="mr-1" /> Aus der Bibliothek entfernen
                </Button>
              </div>
            )}
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section>
          <h2 className="font-serif text-xl font-bold mb-2">Bilder fehlen</h2>
          {fehlendeBilder.size === 0 ? <p className="text-sm text-muted-foreground">Alle Bilder, auf die Karten verweisen, sind da.</p> : (
            <ul className="divide-y rounded-lg border bg-card text-sm">
              {[...fehlendeBilder].map(([karte, pfade]) => (
                <li key={karte} className="px-3 py-2">
                  <Link to={`/intern/bibliothek/karte/${karte}`} className="font-mono text-primary hover:underline">{karte}</Link>
                  <ul className="mt-1 text-xs text-muted-foreground">
                    {pfade.map((p) => <li key={p} className="flex items-center gap-1"><ImageOff size={12} /> bilder/{p}</li>)}
                  </ul>
                </li>
              ))}
            </ul>
          )}

          <h2 className="font-serif text-xl font-bold mt-6 mb-2">Nicht geprüft</h2>
          {offen.length === 0 ? <p className="text-sm text-muted-foreground">Alle Karten sind geprüft.</p> : (
            <ul className="divide-y rounded-lg border bg-card text-sm">
              {offen.map((k) => (
                <li key={k.id} className="flex items-center gap-2 px-3 py-2">
                  <Link to={`/intern/bibliothek/karte/${k.id}`} className="font-mono text-primary hover:underline">{k.id}</Link>
                  <StatusAbzeichen status={k.status} />
                </li>
              ))}
            </ul>
          )}

          <h2 className="font-serif text-xl font-bold mt-6 mb-2">Themenseiten ohne Kurzantwort</h2>
          {ohneKurzantwort.length === 0 ? <p className="text-sm text-muted-foreground">Jede Themenseite hat eine.</p> : (
            <ul className="divide-y rounded-lg border bg-card text-sm">
              {ohneKurzantwort.map((t) => (
                <li key={t.id} className="px-3 py-2">
                  <Link to={`/intern/bibliothek/thema/${t.id}`} className="font-mono text-primary hover:underline">{t.id}</Link>
                </li>
              ))}
            </ul>
          )}

          <h2 className="font-serif text-xl font-bold mt-6 mb-2">Verwaiste Belege</h2>
          {!themen.length ? <p className="text-sm text-muted-foreground">Noch keine Themenseiten.</p>
            : verwaist.length === 0 ? <p className="text-sm text-muted-foreground">Jede Karte steht auf mindestens einer Themenseite.</p> : (
              <details className="rounded-lg border bg-card text-sm">
                <summary className="cursor-pointer px-3 py-2">
                  {kartenZahl(verwaist.length)} auf keiner Themenseite – weder in <code>karten</code>, im Text, im Baum noch über <code>thema</code>
                </summary>
                <ul className="flex flex-wrap gap-x-3 gap-y-1 px-3 pb-3">
                  {verwaist.map((k) => (
                    <li key={k.id}>
                      <Link to={`/intern/bibliothek/karte/${k.id}`} className="font-mono text-primary hover:underline">{k.id}</Link>
                    </li>
                  ))}
                </ul>
              </details>
            )}

          <Ablage />
        </section>

        <section>
          <h2 className="font-serif text-xl font-bold mb-2">Zuletzt geändert</h2>
          {verlauf.length === 0 ? <p className="text-sm text-muted-foreground">Noch nichts.</p> : (
            <ul className="divide-y rounded-lg border bg-card text-sm">
              {verlauf.map((v) => (
                <li key={v.id} className="flex items-baseline justify-between gap-3 px-3 py-1.5">
                  <span>
                    <span className="font-mono">{v.entry_id}</span>{" "}
                    <span className="text-muted-foreground">
                      {{ insert: "neu", update: "geändert", delete: "entfernt" }[v.operation] ?? v.operation}
                      {v.table_name === "library_findings" && " (Fundstellen)"}
                      {v.table_name === "library_images" && " (Bild)"}
                    </span>
                  </span>
                  <span className="text-xs text-muted-foreground whitespace-nowrap">
                    {zeitpunktDe(v.changed_at)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>);
}

/**
 * Wo der Ordner liegt: Adresse der SharePoint-Website und der Weg in deren
 * Dokumentbibliothek. Eine eigene Website oder die der Quellensammlung.
 */
function Ablage() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data: einstellung } = useQuery({
    queryKey: bibliothekSchluessel.ablage(),
    queryFn: ladeAblage,
  });
  const [site, setSite] = useState("");
  const [ordner, setOrdner] = useState("Bibliothek");
  const [pruefung, setPruefung] = useState<{ ok: boolean; text: string } | null>(null);
  const [prueft, setPrueft] = useState(false);

  useEffect(() => {
    if (!einstellung) return;
    setSite(einstellung.site_url ?? "");
    setOrdner(einstellung.folder);
  }, [einstellung]);

  const geaendert = !!einstellung && (site !== (einstellung.site_url ?? "") || ordner !== einstellung.folder);

  const speichern = async () => {
    try {
      await speichereAblage({
        site_url: site.trim() || null,
        folder: ordner.trim().replace(/^\/+|\/+$/g, "") || "Bibliothek",
      });
      setPruefung(null);
      qc.invalidateQueries({ queryKey: bibliothekSchluessel.ablage() });
    } catch (err) {
      toast({ title: "Nicht gespeichert", description: (err as Error).message, variant: "destructive" });
    }
  };

  const pruefen = async () => {
    setPrueft(true);
    try {
      const r = await invokeFunction<{ ok: boolean; site: string; library?: string; folder: string; entries?: number; meldung?: string }>(
        "library-files", { body: { action: "status" } }
      );
      setPruefung(r.ok
        ? { ok: true, text: `Verbunden: „${r.site}“, Ordner „${r.folder}“ mit ${r.entries ?? "?"} Einträgen.` }
        : { ok: false, text: r.meldung ?? "Ordner nicht gefunden." });
    } catch (e) {
      setPruefung({ ok: false, text: (e as Error).message });
    } finally {
      setPrueft(false);
    }
  };

  return (
    <div className="mt-6 rounded-lg border bg-card p-4 space-y-3">
      <h2 className="font-semibold">Ablage in SharePoint</h2>
      <div className="space-y-1">
        <Label htmlFor="bib-site">Adresse der SharePoint-Website</Label>
        <Input id="bib-site" value={site} onChange={(e) => setSite(e.target.value)} placeholder="https://verein.sharepoint.com/sites/Bibliothek" />
      </div>
      <div className="space-y-1">
        <Label htmlFor="bib-ordner">Ordner in den Dokumenten der Website</Label>
        <Input id="bib-ordner" value={ordner} onChange={(e) => setOrdner(e.target.value)} placeholder="Bibliothek" />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={speichern} disabled={!geaendert}>Speichern</Button>
        <Button size="sm" variant="outline" onClick={pruefen} disabled={prueft || geaendert}>
          {prueft ? <Loader2 size={14} className="mr-1 animate-spin" /> : <PlugZap size={14} className="mr-1" />} Verbindung prüfen
        </Button>
      </div>
      {pruefung && (
        <p className={`text-sm flex items-start gap-1.5 ${pruefung.ok ? "text-green-700" : "text-red-700"}`}>
          {pruefung.ok ? <CheckCircle2 size={15} className="mt-0.5 shrink-0" /> : <XCircle size={15} className="mt-0.5 shrink-0" />}
          {pruefung.text}
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        Liegt der Ordner auf der Website der Quellensammlung, ist nichts weiter zu tun. Eine andere Website muss
        für DING eigens freigegeben sein (Schritt 5 der SharePoint-Anleitung, mit ihrer Adresse); ohne Freigabe
        meldet die Prüfung „darf diese Website nicht lesen“.
      </p>
    </div>
  );
}

function FehlerListe({ fehler, titel }: { fehler: Meldung[]; titel: string }) {
  if (!fehler.length) return null;
  return (
    <div className="rounded border border-red-200 bg-red-50 p-2 text-sm text-red-900">
      <p className="font-medium flex items-center gap-1.5"><XCircle size={14} /> {titel} ({fehler.length})</p>
      <ul className="mt-1 space-y-1">
        {fehler.map((f, i) => (
          <li key={i}><span className="font-mono text-xs">{f.datei}</span>: {f.meldung}</li>
        ))}
      </ul>
    </div>
  );
}
