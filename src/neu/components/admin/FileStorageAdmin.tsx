import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Check, FileText, Image, RefreshCw, ScanLine } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { auftragAnstossen, ladeQuellenInSupabase, quellenSchluessel } from "@/daten/quellen";
import { useToast } from "@/hooks/use-toast";
import { useKategorien } from "@/hooks/useKategorien";
import { invokeFunction } from "@/lib/functionError";
import TerminFuss from "@/neu/components/ort/TerminFuss";
import OrdnerWahl from "@/neu/components/quellen/OrdnerWahl";
import VorhandeneQuelle, { type GewaehlteQuelle } from "@/neu/components/quellen/VorhandeneQuelle";

interface Eingang { id: string; name: string; path: string; size: number; mimeType: string | null }

const groesse = (bytes: number) => `${(bytes / 1048576).toLocaleString("de-DE", { maximumFractionDigits: 1 })} MB`;
/** Macht aus einem Dateinamen einen lesbaren Titel; Scans tragen vorn einen Zeitstempel. */
const lesbar = (name: string) => name.replace(/\.[a-z0-9]{2,4}$/i, "").replace(/^\d{13}_/, "").replace(/_+ ?/g, " ").trim();
/** Der Unterordner, in dem eine Datei liegt; direkt im Posteingang leer. */
const unterordner = (d: Eingang) => d.path.split("/").slice(1, -1).join("/");
const dateien = (n: number) => (n === 1 ? "1 Datei" : `${n} Dateien`);
/** Nur aus PDFs liest der Server den Text; das Einsortieren bestellt das Lesen. */
const istPdf = (d: Eingang) => (d.mimeType ?? "").includes("pdf") || /\.pdf$/i.test(d.name);

/**
 * Der Eingangskorb: Dateien, die in SharePoint liegen und noch zu keiner Quelle
 * gehören. Man markiert eine oder mehrere und legt sie in einen Ordner oder
 * Unterordner der Quellensammlung.
 */
export default function FileStorageAdmin() {
  const [gewaehlt, setGewaehlt] = useState<string[]>([]);
  const [offen, setOffen] = useState(false);
  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: quellenSchluessel.eingangskorb(),
    queryFn: () => invokeFunction<{ ordner: string; dateien: Eingang[] }>("sharepoint-files", { body: { action: "inbox" } }),
  });
  const liste = data?.dateien ?? [];
  const markiert = liste.filter((d) => gewaehlt.includes(d.id));
  const alle = liste.length > 0 && markiert.length === liste.length;
  const umschalten = (id: string) => setGewaehlt((g) => (g.includes(id) ? g.filter((x) => x !== id) : [...g, id]));

  return (
    <div className="eingangskorb">
      <div className="kopf-reihe">
        <p>Zieh Scans und Bücher am Rechner in den SharePoint-Ordner „{data?.ordner ?? "Posteingang"}“. Hier sortierst du sie in die Quellensammlung ein.</p>
        <div className="taten">
          <button type="button" className="knopf hell" onClick={() => refetch()} disabled={isFetching}><RefreshCw size={18} aria-hidden className={isFetching ? "animate-spin" : ""} />Neu einlesen</button>
          <Link className="knopf hell" to="/intern/quellen/scannen"><ScanLine size={18} aria-hidden />Buch scannen</Link>
        </div>
      </div>

      {error && <p className="korbfehler">{(error as Error).message}</p>}
      {!error && !isLoading && liste.length === 0 && <p className="korbleer">Alles einsortiert.</p>}
      {liste.length > 0 && (
        <>
          {liste.length > 1 && (
            <button type="button" className="korbzeile alle" aria-pressed={alle} onClick={() => setGewaehlt(alle ? [] : liste.map((d) => d.id))}>
              <i aria-hidden>{alle && <Check />}</i><span>Alle auswählen</span>
            </button>
          )}
          {liste.map((d) => {
            const an = gewaehlt.includes(d.id);
            const Zeichen = istPdf(d) ? FileText : Image;
            return (
              <button key={d.id} type="button" className="korbzeile" aria-pressed={an} onClick={() => umschalten(d.id)}>
                <i aria-hidden>{an && <Check />}</i>
                <Zeichen aria-hidden strokeWidth={1.6} />
                <span>{lesbar(d.name)}<small>{[groesse(d.size), unterordner(d)].filter(Boolean).join(", ")}</small></span>
              </button>
            );
          })}
          <div className="korbfuss">
            <span aria-live="polite">{markiert.length ? `${dateien(markiert.length)} ausgewählt` : "Tippe an, was zusammengehört."}</span>
            <button type="button" className="knopf" disabled={!markiert.length} onClick={() => setOffen(true)}>Einsortieren</button>
          </div>
        </>
      )}
      <Umzug />
      {offen && <Einsortieren dateien={markiert} onSchluss={(erledigt) => { setGewaehlt((g) => g.filter((id) => !erledigt.includes(id))); setOffen(false); if (erledigt.length) void refetch(); }} />}
    </div>
  );
}

/** Fenster „Wohin damit?“: in einen Ordner als neue Quelle, eine einzelne Datei auch zu einer vorhandenen Quelle. */
function Einsortieren({ dateien: auswahl, onSchluss }: { dateien: Eingang[]; onSchluss: (erledigt: string[]) => void }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const kategorien = useKategorien();
  const [liste] = useState(auswahl);
  const einzeln = liste.length === 1;
  const [weg, setWeg] = useState<"ordner" | "quelle">("ordner");
  const [titel, setTitel] = useState(einzeln ? lesbar(liste[0].name) : "");
  const [epochWahl, setEpoch] = useState("");
  // Die Zeiten sind beim Öffnen womöglich noch nicht geladen.
  const epoch = epochWahl || kategorien[0]?.value || "";
  const [ordner, setOrdner] = useState<string | null>(null);
  const [quelle, setQuelle] = useState<GewaehlteQuelle | null>(null);
  const [fertig, setFertig] = useState<string[]>([]);
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState<string[]>([]);

  /** Eine Datei nach der anderen: SharePoint lehnt gleichzeitige Anfragen ab, die denselben Ordner anlegen. */
  const einsortieren = async () => {
    setLaeuft(true);
    setFehler([]);
    const geschafft = [...fertig];
    const gescheitert: string[] = [];
    for (const d of liste.filter((x) => !geschafft.includes(x.id))) {
      try {
        await invokeFunction("sharepoint-files", {
          body: weg === "quelle"
            ? { action: "claim", driveItemId: d.id, sourceId: quelle!.id }
            : { action: "claim", driveItemId: d.id, epoch, folderId: ordner, title: einzeln ? titel.trim() : lesbar(d.name) },
        });
        geschafft.push(d.id);
        setFertig([...geschafft]);
      } catch (err) {
        gescheitert.push(`${d.name}: ${(err as Error).message}`);
      }
    }
    setLaeuft(false);
    if (geschafft.length) {
      if (liste.some((d) => geschafft.includes(d.id) && istPdf(d))) auftragAnstossen();
      void qc.invalidateQueries({ queryKey: quellenSchluessel.ohneDatei() });
      void qc.invalidateQueries({ queryKey: quellenSchluessel.quellen() });
    }
    if (gescheitert.length) return setFehler(gescheitert);
    toast({ variant: "erfolg", title: `${dateien(geschafft.length)} einsortiert`, description: liste.some(istPdf) ? "Den Text für die Suche liest der Server in den nächsten Minuten." : undefined });
    onSchluss(geschafft);
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !laeuft && onSchluss(fertig)}>
      <DialogContent className="terminfenster">
        <DialogHeader>
          <DialogTitle>Wohin damit?</DialogTitle>
          <DialogDescription>{einzeln ? liste[0].name : `${dateien(liste.length)}, jede wird eine eigene Quelle.`}</DialogDescription>
        </DialogHeader>
        <div className="termin-felder">
          {einzeln && (
            <div className="antwortart" role="group" aria-label="Neue oder vorhandene Quelle">
              <button type="button" aria-pressed={weg === "ordner"} onClick={() => setWeg("ordner")}>Neue Quelle</button>
              <button type="button" aria-pressed={weg === "quelle"} onClick={() => setWeg("quelle")}>Vorhandene Quelle</button>
            </div>
          )}
          {weg === "quelle" ? <VorhandeneQuelle gewaehlt={quelle?.id} onWahl={setQuelle} /> : (
            <>
              {einzeln && <div><label htmlFor="korb-titel">Titel</label><input id="korb-titel" value={titel} onChange={(e) => setTitel(e.target.value)} /></div>}
              <div>
                <span className="feldname">Ordner</span>
                <OrdnerWahl epoch={epoch} ordner={ordner} onWahl={(e, o) => { setEpoch(e); setOrdner(o); }} />
              </div>
            </>
          )}
          {laeuft && liste.length > 1 && <Progress value={(fertig.length / liste.length) * 100} className="h-1.5" />}
          {fehler.map((f) => <p key={f} className="korbfehler" role="alert">{f}</p>)}
        </div>
        <TerminFuss text={laeuft ? "Wird einsortiert" : fehler.length ? "Noch einmal versuchen" : "Einsortieren"} gesperrt={laeuft || (weg === "quelle" ? !quelle : !epoch || (einzeln && !titel.trim()))} speichern={() => void einsortieren()} />
      </DialogContent>
    </Dialog>
  );
}

/**
 * Dateien, die noch im eingebauten Speicher liegen, nach SharePoint bringen.
 * Erscheint nur, solange es welche gibt. Bricht der Vorgang ab, macht ein neuer
 * Anlauf dort weiter.
 */
function Umzug() {
  const qc = useQueryClient();
  const { data: rest = [], refetch } = useQuery({ queryKey: quellenSchluessel.inSupabase(), queryFn: ladeQuellenInSupabase });
  const [fertig, setFertig] = useState<number | null>(null);
  const [meldungen, setMeldungen] = useState<string[]>([]);
  if (!rest.length && !meldungen.length) return null;

  const starten = async () => {
    const neu: string[] = [];
    setFertig(0);
    for (const [i, q] of rest.entries()) {
      try {
        const r = await invokeFunction<{ ergebnis: string }>("sharepoint-files", { body: { action: "move", sourceId: q.id } });
        if (r.ergebnis === "fehlt") neu.push(`${q.title}: Die Datei war nicht zu finden. Sie lässt sich an der Quelle nachreichen.`);
      } catch (err) {
        neu.push(`${q.title}: ${(err as Error).message}`);
      }
      setFertig(i + 1);
    }
    setMeldungen(neu);
    setFertig(null);
    void refetch();
    void qc.invalidateQueries({ queryKey: quellenSchluessel.quellen() });
  };

  return (
    <div className="korbumzug">
      {rest.length > 0 && (
        <>
          <p>{rest.length === 1 ? "1 Datei der Quellensammlung liegt" : `${rest.length} Dateien der Quellensammlung liegen`} noch nicht in SharePoint.</p>
          <button type="button" className="knopf hell" disabled={fertig !== null} onClick={() => void starten()}>{fertig === null ? "Nach SharePoint bringen" : `${fertig} von ${rest.length}`}</button>
        </>
      )}
      {meldungen.map((m) => <p key={m} className="korbfehler">{m}</p>)}
    </div>
  );
}
