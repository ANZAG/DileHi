import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Camera, Check } from "lucide-react";
import { auslagenSchluessel, legeAuslageAn, type AuslagenTermin } from "@/daten/auslagen";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { belegPfad, KATEGORIE, type Kategorie } from "@/lib/auslagen";
import { datumDe, heuteIso } from "@/lib/datum";
import { aufCent, zahlAus } from "@/lib/geld";
import { legeDateiMitEintragAb } from "@/daten/ablage";

/** Formular für eine Auslage mit Beleg; sie geht zur Prüfung an die Kasse. */
export default function AuslageEinreichen({ termine, onFertig }: { termine: AuslagenTermin[]; onFertig: () => void }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [titel, setTitel] = useState("");
  const [betrag, setBetrag] = useState("");
  const [datum, setDatum] = useState(heuteIso());
  const [art, setArt] = useState<Kategorie>("material");
  const [termin, setTermin] = useState("");
  const [notiz, setNotiz] = useState("");
  const [beleg, setBeleg] = useState<File | null>(null);
  const summe = aufCent(zahlAus(betrag));

  const einreichen = useMutation({
    mutationFn: () => {
      const pfad = belegPfad(user!.id, beleg!.name);
      return legeDateiMitEintragAb("receipts", pfad, beleg!, () => legeAuslageAn({
        user_id: user!.id, title: titel.trim(), category: art, amount: summe, spent_on: datum,
        event_id: termin || null, note: notiz.trim() || null, receipt_path: pfad,
      }));
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: auslagenSchluessel.alle });
      toast({ variant: "erfolg", title: "Eingereicht", description: "Die Kasse bekommt Bescheid." });
      onFertig();
    },
    meta: { fehler: "Nicht eingereicht" },
  });

  return (
    <form className="auslage-neu" onSubmit={(e: FormEvent) => { e.preventDefault(); einreichen.mutate(); }}>
      <label className="breit">Wofür?<input autoFocus value={titel} onChange={(e) => setTitel(e.target.value)} placeholder="z. B. Lampenöl fürs Lager" /></label>
      <label>Betrag in €<input inputMode="decimal" value={betrag} onChange={(e) => setBetrag(e.target.value)} placeholder="12,50" /></label>
      <label>Bezahlt am<input type="date" value={datum} max={heuteIso()} onChange={(e) => setDatum(e.target.value)} /></label>
      <label>Art
        <select value={art} onChange={(e) => setArt(e.target.value as Kategorie)}>
          {Object.entries(KATEGORIE).map(([wert, name]) => <option key={wert} value={wert}>{name}</option>)}
        </select>
      </label>
      <label>Für eine Veranstaltung?
        <select value={termin} onChange={(e) => setTermin(e.target.value)}>
          <option value="">Nein</option>
          {termine.map((t) => <option key={t.id} value={t.id}>{t.title}, {datumDe(t.start_date.slice(0, 10))}</option>)}
        </select>
      </label>
      <label className="breit">Notiz, wenn nötig<input value={notiz} onChange={(e) => setNotiz(e.target.value)} placeholder="z. B. andere Kontoverbindung" /></label>
      <div className={`belegwahl breit${beleg ? " da" : ""}`}>
        {beleg ? <Check size={20} aria-hidden /> : <Camera size={20} aria-hidden />}<span>{beleg ? "Beleg ist dabei" : "Beleg fotografieren oder auswählen"}</span>
        <input type="file" accept="image/*,application/pdf" aria-label="Beleg" onChange={(e) => setBeleg(e.target.files?.[0] ?? null)} />
      </div>
      <p className="breit">
        {termin
          ? "Das sehen nur du, Schatzmeister und Vorstand und wer die Veranstaltung leitet oder dort die Küche macht."
          : "Das sehen nur du, Schatzmeister und Vorstand."}
      </p>
      <div className="breit">
        <button type="submit" className="knopf" disabled={!titel.trim() || !(summe > 0) || !datum || !beleg || einreichen.isPending}>Einreichen</button>
        <button type="button" className="knopf hell" onClick={onFertig}>Abbrechen</button>
      </div>
    </form>
  );
}
