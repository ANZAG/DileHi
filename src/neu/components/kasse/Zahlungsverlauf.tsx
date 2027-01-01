import { useState } from "react";
import HalteKnopf from "@/components/ui/HalteKnopf";
import type { Beitragszahlung } from "@/daten/mitglieder";
import { heuteIso } from "@/lib/datum";
import { nachMuster } from "@/lib/datumsmuster";
import { euroKurz, zahlAus } from "@/lib/geld";

export type NeueZahlung = { betrag: number; eingang: string; notiz: string };

const kurz = (tag: string) => nachMuster(tag, "d. M. yyyy");

/**
 * Alle Zahlungen eines Mitglieds für ein Jahr, darunter das Feld für die nächste.
 *
 * @param rest Was noch offen ist; `null`, solange kein Satz festgelegt ist.
 */
export function Zahlungsverlauf({ wer, jahr, rest, zahlungen, laeuft, name, onNeu, onStorno }: {
  wer: string; jahr: number; rest: number | null; zahlungen: Beitragszahlung[]; laeuft: boolean;
  name: (userId: string | null) => string;
  onNeu: (zahlung: NeueZahlung) => void;
  onStorno: (zahlungId: string) => void;
}) {
  const [betrag, setBetrag] = useState(rest ? String(rest).replace(".", ",") : "");
  const [eingang, setEingang] = useState(() => heuteIso());
  const [notiz, setNotiz] = useState("");
  const [storno, setStorno] = useState<string | null>(null);
  const zahl = zahlAus(betrag);
  const herkunft = (z: Beitragszahlung) => [
    `Eingetragen von ${name(z.created_by)} am ${kurz(z.created_at)}`, z.note,
    z.voided_at && `Storniert von ${name(z.voided_by)} am ${kurz(z.voided_at)}`,
  ].filter(Boolean).join(". ");

  return (
    <div className="verlauf">
      {zahlungen.length > 0 && (
        <ol>
          {zahlungen.map((z) => (
            <li key={z.id} className={z.voided_at ? "storniert" : ""}>
              <span><b>{nachMuster(z.paid_at, "d. MMMM yyyy")}</b><small>{herkunft(z)}</small></span>
              <strong>{euroKurz(Number(z.amount))}</strong>
              {!z.voided_at && (storno === z.id
                ? <span className="frage"><HalteKnopf was="Ja, stornieren" onGehalten={() => { setStorno(null); onStorno(z.id); }} /><button type="button" onClick={() => setStorno(null)}>Abbrechen</button></span>
                : <button type="button" onClick={() => setStorno(z.id)}>Stornieren</button>)}
            </li>
          ))}
        </ol>
      )}
      {rest !== 0 && (
        <form className="angabe-offen zahlung-neu" onSubmit={(e) => { e.preventDefault(); if (zahl > 0) onNeu({ betrag: zahl, eingang, notiz: notiz.trim() }); }}>
          <label><span className="feldname">Betrag in Euro</span><input inputMode="decimal" value={betrag} onChange={(e) => setBetrag(e.target.value)} /></label>
          <label><span className="feldname">Eingegangen am</span><input type="date" value={eingang} max={heuteIso()} onChange={(e) => setEingang(e.target.value)} /></label>
          <label><span className="feldname">Notiz</span><input value={notiz} onChange={(e) => setNotiz(e.target.value)} placeholder="Wenn nötig" /></label>
          <button type="submit" className="knopf" disabled={laeuft || !(zahl > 0) || !eingang} aria-label={`Zahlung von ${wer} für ${jahr} eintragen`}>Eintragen</button>
        </form>
      )}
    </div>
  );
}
