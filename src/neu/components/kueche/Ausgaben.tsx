import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Camera, Check, FileImage, Plus } from "lucide-react";
import { auslagenSchluessel, legeAuslageAn } from "@/daten/auslagen";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { useDateiOeffnen } from "@/hooks/useDateiOeffnen";
import { legeDateiAb, legeDateiMitEintragAb } from "@/daten/ablage";
import { planungSchluessel } from "@/daten/planung";
import { aufCent, euro, zahlAus } from "@/lib/geld";
import { nachMuster } from "@/lib/datumsmuster";
import { belegPfad } from "@/lib/auslagen";
import { heuteIso } from "@/lib/datum";
import { Abschnitt } from "@/neu/components/anmeldung/Dashboard";
import { Loeschzeile, Zustaendig, type Mitglied } from "@/neu/components/planung/Bausteine";
import type { Topfausgabe } from "./essensgeld";

export interface Ausgabenzeile { id: string; was: string; betrag: number; am: string; zusatz?: string; beleg?: string | null }

/**
 * Was eingekauft wurde.
 *
 * @param eintragen Formular hinter „Ausgabe eintragen“; ohne Angabe nur Anzeige.
 */
export default function Ausgaben({ titel = "Ausgaben", zeilen, onWeg, eintragen }: {
  titel?: string;
  zeilen: Ausgabenzeile[];
  onWeg?: (id: string) => void;
  eintragen?: (schliesse: () => void) => React.ReactNode;
}) {
  const [neu, setNeu] = useState(false);
  const oeffneDatei = useDateiOeffnen();
  const mitBeleg = zeilen.some((a) => a.beleg);
  return (
    <Abschnitt titel={titel}>
      {zeilen.length > 0 && (
        <ul className={`ausgaben${onWeg ? " loeschbar" : ""}${mitBeleg ? "" : " ohne-beleg"}`}>
          {zeilen.map((a) => (
            <Loeschzeile key={a.id} was={a.was} onWeg={onWeg && (() => onWeg(a.id))}>{(papierkorb) => <>
              <p><b>{a.was}</b><small>{[nachMuster(a.am, "d. MMMM"), a.zusatz].filter(Boolean).join(", ")}</small></p>
              <strong>{euro(a.betrag)}</strong>
              {a.beleg ? <button type="button" className="rund" aria-label={`Beleg zu „${a.was}“ ansehen`} onClick={() => oeffneDatei("receipts", a.beleg!)}><FileImage size={18} /></button> : mitBeleg && <span />}
              {papierkorb}
            </>}</Loeschzeile>
          ))}
        </ul>
      )}
      {zeilen.length === 0 && !neu && <p className="dash-satz">Noch nichts ausgegeben.</p>}
      {eintragen && (neu ? eintragen(() => setNeu(false)) : <button type="button" className="punkt-dazu" onClick={() => setNeu(true)}><Plus size={20} aria-hidden /> Ausgabe eintragen</button>)}
    </Abschnitt>
  );
}

/**
 * Trägt eine Ausgabe ein: entweder für den Topf, den alle gefüllt haben, oder
 * als Auslage, die die Kasse des Vereins erstattet. Nur dort muss ein Beleg dabei sein.
 */
export function Eintragen({ eventId, onFertig, topf }: {
  eventId: string;
  onFertig: () => void;
  topf?: { mitglieder: Mitglied[]; onDazu: (a: Topfausgabe) => void };
}) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [wofuer, setWofuer] = useState("");
  const [betrag, setBetrag] = useState("");
  const [beleg, setBeleg] = useState<File | null>(null);
  const [wer, setWer] = useState<string>();
  const summe = aufCent(zahlAus(betrag));
  const trageEin = useMutation({
    mutationFn: async () => {
      const pfad = beleg && belegPfad(user!.id, beleg.name);
      if (topf) {
        if (pfad) await legeDateiAb("receipts", pfad, beleg);
        topf.onDazu({ id: crypto.randomUUID(), was: wofuer.trim(), betrag: summe, am: heuteIso(), wer, beleg: pfad ?? undefined });
        return;
      }
      await legeDateiMitEintragAb("receipts", pfad!, beleg!, () =>
        legeAuslageAn({ user_id: user!.id, title: wofuer.trim(), category: "food", amount: summe, spent_on: heuteIso(), event_id: eventId, receipt_path: pfad! }));
    },
    onSuccess: () => {
      if (!topf) {
        qc.invalidateQueries({ queryKey: auslagenSchluessel.alle });
        qc.invalidateQueries({ queryKey: planungSchluessel.kuechenausgaben(eventId) });
        toast({ variant: "erfolg", title: "Eingetragen", description: "Die Kasse bekommt Bescheid." });
      }
      onFertig();
    },
    meta: { fehler: "Nicht eingetragen" },
  });
  return (
    <form className="ausgabe-neu" onSubmit={(e: FormEvent) => { e.preventDefault(); trageEin.mutate(); }}>
      <input autoFocus value={wofuer} onChange={(e) => setWofuer(e.target.value)} aria-label="Wofür" placeholder="Wofür? z. B. Hofladen, Gemüse" />
      <input value={betrag} onChange={(e) => setBetrag(e.target.value)} inputMode="decimal" aria-label="Betrag in Euro" placeholder="Betrag in €" />
      <label className={`belegwahl${beleg ? " da" : ""}`}>
        {beleg ? <Check size={20} aria-hidden /> : <Camera size={20} aria-hidden />}<span>{beleg ? "Beleg ist dabei" : topf ? "Beleg fotografieren, wenn du magst" : "Beleg fotografieren"}</span>
        <input type="file" accept="image/*,application/pdf" onChange={(e) => setBeleg(e.target.files?.[0] ?? null)} />
      </label>
      {topf
        ? <div className="bezahltvon"><span>Bezahlt</span><Zustaendig wer={wer} mitglieder={topf.mitglieder} ich={user?.id} wofuer="Wer hat ausgelegt" leer="aus dem Pool" ichText="Ich habe es ausgelegt" onWahl={setWer} /></div>
        : <p className="dash-hinweis">Geht als deine Auslage an die Kasse. Du musst sie nicht noch einmal einreichen.</p>}
      <div>
        <button type="submit" className="knopf" disabled={!wofuer.trim() || !(summe > 0) || (!topf && !beleg) || trageEin.isPending}>{topf ? "Eintragen" : "Einreichen"}</button>
        <button type="button" className="knopf hell" onClick={onFertig}>Abbrechen</button>
      </div>
    </form>
  );
}
