import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { Veranstaltung } from "@/daten/veranstaltungen";
import { uebertrageStimme } from "@/daten/versammlungen";
import { wahlSchluessel, type Stimmberechtigter } from "@/daten/wahlen";
import { fehlermeldung } from "@/lib/fehlermeldung";
import { nachMuster } from "@/lib/datumsmuster";

/** Ein Mitglied überträgt die eigene Stimme. Wie viele Stimmen andere schon haben, erfährt es dabei nicht. */
export function Vollmacht({ termin, themaId, ich, stimmen, namen, onClose }: {
  termin: Veranstaltung; themaId: string; ich: string; stimmen: Stimmberechtigter[]; namen: Record<string, string>; onClose: () => void;
}) {
  const qc = useQueryClient();
  const [wahl, setWahl] = useState("");
  const vertreter = stimmen.find((s) => s.user_id === ich)?.represented_by;
  const uebertrage = useMutation({
    mutationFn: (an: string | null) => uebertrageStimme(themaId, an),
    onSuccess: () => qc.invalidateQueries({ queryKey: wahlSchluessel.stimmberechtigte() }),
    // Der Grund steht im Fenster, wo sich jemand anderes wählen lässt.
    onError: () => setWahl(""),
  });

  return (
    <Dialog open onOpenChange={(offen) => !offen && onClose()}>
      <DialogContent className="vollmacht">
        <DialogHeader>
          <DialogTitle>Vertretung</DialogTitle>
          <DialogDescription>
            Ich, <b>{namen[ich]}</b>, übertrage meine Stimme für die {termin.title} am <b>{nachMuster(termin.start_date, "d. MMMM yyyy")}</b> an
          </DialogDescription>
        </DialogHeader>
        {vertreter ? (
          <>
            <p className="wer">{namen[vertreter]}</p>
            <p role="status">Erteilt. Der Vorstand sieht es jetzt. Bis zum Beginn kannst du es zurückziehen.</p>
            <button type="button" className="knopf hell" disabled={uebertrage.isPending} onClick={() => uebertrage.mutate(null)}>Zurückziehen</button>
          </>
        ) : (
          <>
            <select aria-label="Wer stimmt für dich ab?" value={wahl} onChange={(e) => { setWahl(e.target.value); uebertrage.reset(); }}>
              <option value="">Bitte wählen</option>
              {stimmen.filter((s) => s.user_id !== ich && s.vote_count > 0).map((s) => ({ id: s.user_id, name: namen[s.user_id] ?? "" })).sort((a, b) => a.name.localeCompare(b.name, "de")).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
            <button type="button" className="knopf" disabled={!wahl || uebertrage.isPending} onClick={() => uebertrage.mutate(wahl)}>Stimme übertragen</button>
          </>
        )}
        {uebertrage.isError && <p role="alert">{fehlermeldung(uebertrage.error)}</p>}
      </DialogContent>
    </Dialog>
  );
}
