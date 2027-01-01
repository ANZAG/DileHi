import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText } from "lucide-react";
import MarkdownToolbar from "@/components/markdown/MarkdownToolbar";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { ankuendigungSchluessel, ladeAnkuendigungen, legeAnkuendigungAn } from "@/daten/ankuendigungen";
import { ladeVeranstaltungen, legeVeranstaltungAn, veranstaltungSchluessel, type Veranstaltung } from "@/daten/veranstaltungen";
import { useAuth } from "@/hooks/useAuth";
import { useBranding } from "@/hooks/useBranding";
import { useToast } from "@/hooks/use-toast";
import { nachMuster } from "@/lib/datumsmuster";
import { zeitraumSpalten } from "@/lib/termine";
import { useStandardabstimmungen } from "@/neu/components/abstimmung/useStandardabstimmungen";
import { useNamen } from "@/neu/components/Themen";
import OrtFeld from "@/neu/components/ort/OrtFeld";
import { ortZuerst } from "@/neu/components/ort/ortZuerst";
import TerminFuss from "@/neu/components/ort/TerminFuss";
import { istJhv, istVersammlung, naechsterTitel } from "@/neu/components/versammlung/stand";
import { jhvEinladung, letztesWahljahr, mitNeuemTermin, mitWahlen, satzungshinweis, wahlenFaellig, type Terminangaben } from "@/neu/components/versammlung/vorlage";

/**
 * Das eine Fenster für alles, was der Vorstand ankündigt: mit Termin wird es
 * eine Versammlung samt Einladung, ohne Termin eine Nachricht an alle.
 *
 * @param offenerTermin Die nächste Versammlung, solange noch niemand dazu eingeladen hat.
 * @param terminSteht   Ist schon eine Versammlung geplant, beginnt das Fenster ohne Termin.
 * @param darfSchreiben Ankündigungen sind in der Datenbank an ein Recht gebunden, Termine nicht.
 */
export function NeueAnkuendigung({ offenerTermin, terminSteht, darfSchreiben, onFertig }: {
  offenerTermin?: Veranstaltung;
  terminSteht: boolean;
  darfSchreiben: boolean;
  onFertig: () => void;
}) {
  const { user, roles, roleLabels } = useAuth();
  const { org_name: verein } = useBranding();
  const namen = useNamen();
  const { toast } = useToast();
  const qc = useQueryClient();
  const legeAbstimmungenBereit = useStandardabstimmungen();
  const { data: termine = [] } = useQuery({ queryKey: veranstaltungSchluessel.liste(), queryFn: ladeVeranstaltungen });
  const { data: ankuendigungen = [] } = useQuery({ queryKey: ankuendigungSchluessel.liste(), queryFn: ladeAnkuendigungen });

  const [mitTermin, setMitTermin] = useState(!darfSchreiben || !!offenerTermin || !terminSteht);
  const [eigenerTitel, setEigenerTitel] = useState<string | null>(null);
  const [eigenerOrt, setEigenerOrt] = useState<string | null>(null);
  const [tag, setTag] = useState("");
  const [uhrzeit, setUhrzeit] = useState("10:00");
  const [text, setText] = useState("");
  const [eigeneWahlen, setEigeneWahlen] = useState<boolean | null>(null);
  const textfeld = useRef<HTMLTextAreaElement>(null);
  // Scheitert nach dem Termin die Einladung, darf ein zweiter Versuch ihn nicht noch einmal anlegen.
  const angelegt = useRef<string | null>(null);

  const neuerTermin = mitTermin && !offenerTermin;
  const titel = eigenerTitel ?? (!mitTermin ? "" : offenerTermin ? `Einladung: ${offenerTermin.title}` : naechsterTitel(termine));
  const ort = eigenerOrt ?? termine.filter((t) => istVersammlung(t.title)).sort((a, b) => b.start_date.localeCompare(a.start_date))[0]?.location ?? "";
  const inhalt = text.trim();

  const versammlungstitel = offenerTermin?.title ?? titel;
  const jhv = mitTermin && istJhv(versammlungstitel);
  const termin: Terminangaben = offenerTermin
    ? { tag: nachMuster(offenerTermin.start_date, "yyyy-MM-dd"), uhrzeit: nachMuster(offenerTermin.start_date, "HH:mm"), ort: offenerTermin.location ?? "" }
    : { tag, uhrzeit, ort };
  const zuletztGewaehlt = letztesWahljahr(ankuendigungen);
  const jahr = Number(versammlungstitel.match(/\b20\d\d\b/)?.[0] ?? (termin.tag.slice(0, 4) || new Date().getFullYear()));
  const faellig = wahlenFaellig(jahr, zuletztGewaehlt);
  const wahlen = jhv && (eigeneWahlen ?? faellig);

  const hinweis = jhv && termin.tag && <p className="hinweis">{satzungshinweis(termin.tag)}</p>;

  const aendereTermin = (neu: Partial<Terminangaben>) => {
    if (neu.tag !== undefined) setTag(neu.tag);
    if (neu.uhrzeit !== undefined) setUhrzeit(neu.uhrzeit);
    if (neu.ort !== undefined) setEigenerOrt(neu.ort);
    setText(mitNeuemTermin(text, termin, { ...termin, ...neu }));
  };
  const aendereWahlen = (an: boolean) => {
    setEigeneWahlen(an);
    setText(mitWahlen(text, an));
  };
  const ladeVorlage = () => {
    // Der Katalog ist nach Rang geordnet: Unterschrieben wird mit dem höchsten Amt.
    const amt = Object.keys(roleLabels).find((r) => roles.includes(r));
    // Ab jetzt steht die Auswahl im Text; ein anderer Titel darf sie nicht mehr umstellen.
    setEigeneWahlen(wahlen);
    setText(mitWahlen(jhvEinladung(termin, { name: namen[user!.id] ?? "", amt: amt && roleLabels[amt], verein }), wahlen));
  };

  const veroeffentliche = useMutation({
    mutationFn: async () => {
      if (neuerTermin && !angelegt.current) {
        angelegt.current = await legeVeranstaltungAn({
          title: titel.trim(),
          location: ort.trim() || null,
          ...zeitraumSpalten({ startDate: tag, startTime: uhrzeit, endDate: "", endTime: "", allDay: false }),
          created_by: user!.id,
          // Fragen zur Versammlung stehen unter ihrer Einladung, ein zweiter Ort dafür verwirrt.
          forum_thread_wanted: false,
        });
        void legeAbstimmungenBereit(angelegt.current, titel.trim(), tag, wahlen);
      }
      if (!inhalt) return;
      const terminId = offenerTermin?.id ?? angelegt.current;
      await legeAnkuendigungAn({ title: titel.trim(), content: text, created_by: user!.id, ...(mitTermin && terminId && { event_id: terminId }) });
      if (mitTermin && offenerTermin) void legeAbstimmungenBereit(offenerTermin.id, offenerTermin.title, offenerTermin.start_date, wahlen);
    },
    onSuccess: () => {
      toast({ variant: "erfolg", title: neuerTermin ? "Versammlung angelegt" : "Veröffentlicht" });
      onFertig();
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ankuendigungSchluessel.liste() });
      if (neuerTermin) void qc.invalidateQueries({ queryKey: veranstaltungSchluessel.liste() });
    },
    meta: { fehler: "Nicht veröffentlicht" },
  });

  // Ohne Einladung erkennt die Seite eine Versammlung nur am Titel.
  const unerkannt = neuerTermin && !!titel.trim() && !inhalt && !istVersammlung(titel);
  const vollstaendig = !!titel.trim() && (neuerTermin ? !!tag && !!uhrzeit && !unerkannt : !!inhalt);

  return (
    <Dialog open onOpenChange={(o) => !o && onFertig()}>
      <DialogContent className="terminfenster" onEscapeKeyDown={ortZuerst}>
        <DialogHeader>
          <DialogTitle>{mitTermin ? offenerTermin ? "Einladung schreiben" : "Neue Versammlung" : "Neue Ankündigung"}</DialogTitle>
          <DialogDescription>
            {!mitTermin ? "Eine Nachricht an alle Mitglieder." : offenerTermin ? "Alle Mitglieder sehen sie bei der Versammlung." : "Sie steht danach auch im Kalender."}
          </DialogDescription>
        </DialogHeader>
        <form className="termin-felder ankuendigung-neu" onSubmit={(e) => e.preventDefault()}>
          {darfSchreiben && (
            <div className="antwortart" role="group" aria-label="Art der Ankündigung">
              <button type="button" aria-pressed={mitTermin} onClick={() => setMitTermin(true)}>{offenerTermin ? `Zum ${nachMuster(offenerTermin.start_date, "d. MMMM")}` : "Mit Termin"}</button>
              <button type="button" aria-pressed={!mitTermin} onClick={() => setMitTermin(false)}>Ohne Termin</button>
            </div>
          )}
          <div>
            <label htmlFor="ak-titel">Titel</label>
            <input id="ak-titel" value={titel} onChange={(e) => setEigenerTitel(e.target.value)} placeholder={mitTermin ? undefined : "Worum geht es?"} />
            {unerkannt && <p className="hinweis">Nimm das Wort „Versammlung“ in den Titel oder schreib gleich die Einladung dazu, damit sie auf dieser Seite erscheint.</p>}
          </div>
          {neuerTermin && (
            <>
              <div className="wann">
                <label htmlFor="ak-tag">Beginn</label>
                <input id="ak-tag" type="date" value={tag} onChange={(e) => aendereTermin({ tag: e.target.value })} />
                <input type="time" aria-label="Uhrzeit" value={uhrzeit} onChange={(e) => aendereTermin({ uhrzeit: e.target.value })} />
                {hinweis}
              </div>
              <div>
                <label htmlFor="ak-ort">Ort</label>
                <OrtFeld id="ak-ort" wert={ort} setWert={(neu) => aendereTermin({ ort: neu })} />
              </div>
            </>
          )}
          {!neuerTermin && hinweis}
          {jhv && (
            <div className="schalterzeile">
              <span>Wahlen stehen an<small>{faellig && `Zuletzt ${zuletztGewaehlt} gewählt, die Amtszeit dauert zwei Jahre. `}Vorstand und Revisor kommen in die Tagesordnung und als Abstimmung dazu.</small></span>
              <Switch checked={wahlen} onCheckedChange={aendereWahlen} aria-label="Wahlen stehen an" />
            </div>
          )}
          {darfSchreiben && (
            <div>
              <div className="mit-vorlage">
                <label htmlFor="ak-text">{mitTermin ? "Einladung" : "Text"}</label>
                {jhv && !inhalt && <button type="button" onClick={ladeVorlage}><FileText size={17} aria-hidden />JHV-Vorlage laden</button>}
              </div>
              <div className="schreibfeld">
                <MarkdownToolbar textareaRef={textfeld} value={text} onChange={setText} />
                <textarea ref={textfeld} id="ak-text" rows={inhalt && jhv ? 14 : 6} value={text} onChange={(e) => setText(e.target.value)} />
              </div>
              {mitTermin && <p className="hinweis">Nummerierte Zeilen werden zur Tagesordnung.{neuerTermin && " Die Einladung kannst du auch später schreiben."}</p>}
            </div>
          )}
        </form>
        <TerminFuss text={neuerTermin ? "Anlegen" : "Veröffentlichen"} gesperrt={!vollstaendig || veroeffentliche.isPending} speichern={() => veroeffentliche.mutate()} />
      </DialogContent>
    </Dialog>
  );
}
