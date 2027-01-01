import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { aendereAbstimmung, kandidatenAusText, loescheAbstimmungen, wahlSchluessel, type Abstimmung } from "@/daten/wahlen";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import type { Veranstaltung } from "@/daten/veranstaltungen";
import { Namen } from "@/neu/components/abstimmung/Namen";
import { bereiteVor, JA_NEIN, vorgeschlagene } from "@/neu/components/abstimmung/personen";
import TerminFuss from "@/neu/components/ort/TerminFuss";
import { themaTitel } from "@/neu/components/versammlung/stand";

const NEU = "neu";

/**
 * Eine Abstimmung anlegen oder, solange sie ein Entwurf ist, ändern.
 *
 * Aus einer Versammlung heraus steht das Thema fest und wird bei der ersten
 * Abstimmung von selbst angelegt. Sonst lässt es sich wählen.
 */
export function AbstimmungsFenster({ wahl, themen = [], themaId, termin, onClose }: {
  wahl?: Abstimmung;
  /** Offene Themen zur Auswahl; leer, wenn das Thema feststeht. */
  themen?: { id: string; title: string }[];
  themaId?: string;
  /** Die Versammlung, zu der die Abstimmung gehört. */
  termin?: Veranstaltung;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [titel, setTitel] = useState(wahl?.title ?? "");
  const [beschreibung, setBeschreibung] = useState(wahl?.description ?? "");
  const bisher = wahl?.candidates.map((k) => k.name) ?? JA_NEIN;
  const [art, setArt] = useState<"janein" | "personen" | "eigene">(wahl?.is_person_vote ? "personen" : bisher.join() !== JA_NEIN.join() ? "eigene" : "janein");
  const [antworten, setAntworten] = useState(art === "eigene" ? bisher.join("\n") : "");
  const [personen, setPersonen] = useState(wahl && art === "personen" ? vorgeschlagene(wahl) : []);
  const [thema, setThema] = useState(themaId ?? themen[0]?.id ?? NEU);
  const [neuesThema, setNeuesThema] = useState("");

  const kandidaten = art === "eigene" ? kandidatenAusText(antworten) : art === "personen" ? personen : JA_NEIN;
  const waehlbar = !wahl && !termin;
  const titelDesThemas = termin ? themaTitel(termin) : neuesThema.trim();
  const vollstaendig = titel.trim() && (art === "personen" || kandidaten.length > 1) && (wahl || thema !== NEU || titelDesThemas);

  const fertig = (title: string) => { void qc.invalidateQueries({ queryKey: wahlSchluessel.alle }); toast({ variant: "erfolg", title }); onClose(); };
  const sichere = useMutation({
    mutationFn: async () => {
      const inhalt = { titel: titel.trim(), beschreibung: beschreibung.trim() || null, kandidaten, personenwahl: art === "personen" };
      if (wahl) return aendereAbstimmung(wahl.id, inhalt);
      return bereiteVor([inhalt], { themaId: thema === NEU ? undefined : thema, themaTitel: titelDesThemas, terminId: termin?.id, userId: user!.id });
    },
    onSuccess: () => fertig(wahl ? "Abstimmung geändert" : "Abstimmung vorbereitet"),
    meta: { fehler: "Nicht gespeichert" },
  });
  const loesche = useMutation({
    mutationFn: () => loescheAbstimmungen([wahl!], user!.id),
    onSuccess: () => fertig("Abstimmung gelöscht"),
    meta: { fehler: "Nicht gelöscht" },
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="terminfenster">
        <DialogHeader>
          <DialogTitle>{wahl ? "Abstimmung bearbeiten" : "Neue Abstimmung"}</DialogTitle>
          <DialogDescription>{termin ? "Mitglieder sehen sie erst, wenn du sie im Termin öffnest." : "Mitglieder sehen sie erst, wenn du sie startest."}</DialogDescription>
        </DialogHeader>
        <div className="termin-felder">
          <div>
            <label htmlFor="ab-frage">Frage</label>
            <input id="ab-frage" value={titel} onChange={(e) => setTitel(e.target.value)} placeholder="z. B. Neues Gemeinschaftszelt anschaffen?" />
          </div>
          <div>
            <span id="ab-antworten" className="feldname">Antworten</span>
            <div className="antwortart" role="group" aria-labelledby="ab-antworten">
              <button type="button" aria-pressed={art === "janein"} onClick={() => setArt("janein")}>Ja, Nein</button>
              <button type="button" aria-pressed={art === "personen"} onClick={() => setArt("personen")}>Personen</button>
              <button type="button" aria-pressed={art === "eigene"} onClick={() => setArt("eigene")}>Eigene</button>
            </div>
            {art === "personen" && <Namen namen={personen} onChange={setPersonen} />}
            <p className="hinweis">{art === "janein" ? "Enthaltung ist immer dabei." : art === "personen" ? `Die Namen kannst du auch erst ${termin ? "in der Versammlung" : "vor dem Start"} eintragen.` : ""}</p>
            {art === "eigene" && <textarea className="antworten" rows={3} aria-label="Eigene Antworten, eine je Zeile" placeholder="Eine Antwort je Zeile" value={antworten} onChange={(e) => setAntworten(e.target.value)} />}
          </div>
          <div>
            <label htmlFor="ab-text">Begründung, wenn nötig</label>
            <textarea id="ab-text" rows={2} value={beschreibung} onChange={(e) => setBeschreibung(e.target.value)} placeholder={termin && "Steht beim Abstimmen dabei und später im Protokoll"} />
          </div>
          {waehlbar && (
            <div>
              <label htmlFor="ab-thema">Gehört zu</label>
              <select id="ab-thema" value={thema} onChange={(e) => setThema(e.target.value)}>
                {themen.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
                <option value={NEU}>Neues Thema</option>
              </select>
              {thema === NEU && <input className="antworten" aria-label="Name des neuen Themas" placeholder="Name des neuen Themas" value={neuesThema} onChange={(e) => setNeuesThema(e.target.value)} />}
            </div>
          )}
        </div>
        <TerminFuss text={wahl ? "Speichern" : "Vorbereiten"} gesperrt={!vollstaendig || sichere.isPending} speichern={() => sichere.mutate()}
          titel={wahl?.title} folge="Sie ist noch ein Entwurf, es hat niemand abgestimmt." loeschen={wahl && (() => loesche.mutate())} />
      </DialogContent>
    </Dialog>
  );
}
