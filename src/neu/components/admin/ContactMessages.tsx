import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ladeNamen, wahlSchluessel } from "@/daten/wahlen";
import { ladeKontaktantworten, ladeKontaktnachrichten, loescheKontaktnachricht, vermerkeErledigt, wartendeAnfragen, websiteSchluessel } from "@/daten/website";
import { invokeFunction } from "@/lib/functionError";
import { useAuth } from "@/hooks/useAuth";
import { useWoerter } from "@/hooks/useBranding";
import { useToast } from "@/hooks/use-toast";
import { Check, Minus, Plus, Trash2 } from "lucide-react";
import ForumEditor from "@/components/forum/ForumEditorNachgeladen";
import { sanitizePostHtml } from "@/components/forum/sanitize";
import { Rueckfrage } from "@/components/ui/rueckfrage";
import { useWegklappen, Wegklappen } from "@/components/ui/wegklappen";
import { nachMuster } from "@/lib/datumsmuster";

type Nachricht = Awaited<ReturnType<typeof ladeKontaktnachrichten>>[number];

const wann = (zeitpunkt: string) => nachMuster(zeitpunkt, "d. MMMM, HH:mm");
const nurText = (html: string) => new DOMParser().parseFromString(html, "text/html").body.textContent ?? "";

/** Zerlegt Anfragen aus dem Veranstalterformular in ihre Felder; freie Nachrichten bleiben, wie sie sind. */
function felderAus(nachricht: string): { name: string; wert: string }[] {
  const felder = nachricht.split("\n").flatMap((z) => {
    const m = z.match(/^(Name|Organisation|Art|Datum|Ort|Besucherzahl|Epoche|Nachricht):\s*(.+)/);
    return m ? [{ name: m[1], wert: m[2] }] : [];
  });
  return felder.length >= 2 ? felder : [];
}

/**
 * Anfragen von der Website: was noch wartet zuerst, Beantwortetes und
 * Abgehaktes eingeklappt. Eine Nachricht öffnet sich in der Liste mit Verlauf und Antwortfeld.
 */
export default function ContactMessages() {
  const { user, hasPermission } = useAuth();
  const woerter = useWoerter();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [offen, setOffen] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [loeschen, setLoeschen] = useState(false);
  const [archiv, setArchiv] = useState(false);
  const { wegklappen, istWeg } = useWegklappen();

  const { data: nachrichten = [], isLoading } = useQuery({ queryKey: websiteSchluessel.nachrichten(), queryFn: ladeKontaktnachrichten });
  const { data: antworten = [] } = useQuery({ queryKey: websiteSchluessel.antworten(), queryFn: ladeKontaktantworten });
  const { data: namen = [] } = useQuery({ queryKey: wahlSchluessel.namen(), queryFn: ladeNamen });
  const nameVon = (id: string | null) => namen.find((p) => p.id === id)?.display_name ?? "Unbekannt";
  const zu = (n: Nachricht) => antworten.filter((a) => a.contact_message_id === n.id);

  const loesche = useMutation({
    mutationFn: loescheKontaktnachricht,
    onSuccess: (_, id) => wegklappen(id, () => Promise.all([websiteSchluessel.nachrichten(), websiteSchluessel.antworten()].map((queryKey) => qc.invalidateQueries({ queryKey })))),
    meta: { fehler: "Nicht gelöscht" },
  });
  const hakeAb = useMutation({
    mutationFn: ({ id, erledigt }: { id: string; erledigt: boolean }) => vermerkeErledigt(id, erledigt ? user!.id : null),
    onSuccess: async (_, { erledigt }) => {
      setOffen(null);
      await qc.invalidateQueries({ queryKey: websiteSchluessel.nachrichten() });
      toast({ variant: "erfolg", title: erledigt ? "Als erledigt abgelegt" : "Wartet wieder" });
    },
    meta: { fehler: "Nicht gespeichert" },
  });
  const sende = useMutation({
    mutationFn: async (n: Nachricht) => {
      const antwort = await invokeFunction<{ success?: boolean }>("reply-contact", { body: { to: n.email, name: n.name, message: text, contact_message_id: n.id } });
      if (!antwort?.success) throw new Error("Die Antwort ist nicht rausgegangen.");
    },
    onSuccess: (_, n) => {
      toast({ variant: "erfolg", title: "Antwort gesendet", description: `Sie ging an ${n.email}.` });
      setText(""); setOffen(null);
      qc.invalidateQueries({ queryKey: websiteSchluessel.antworten() });
    },
    meta: { fehler: "Nicht gesendet" },
  });

  if (isLoading) return null;
  if (!nachrichten.length) return <p className="erklaert">Zurzeit gibt es keine Anfragen. Neue kommen über das Kontaktformular der Website.</p>;

  const wartend = wartendeAnfragen(nachrichten, antworten), erledigt = nachrichten.filter((n) => !wartend.includes(n));

  const zeile = (n: Nachricht) => {
    const auf = offen === n.id, felder = felderAus(n.message), verlauf = zu(n);
    return (
      <Wegklappen key={n.id} weg={istWeg(n.id)}>
        <article className={`anfrage${auf ? " offen" : ""}`}>
          <button type="button" className="kopfzeile-anfrage" aria-expanded={auf} onClick={() => { setOffen(auf ? null : n.id); setText(""); setLoeschen(false); }}>
            <span><b>{n.name}</b><small>{auf ? n.email : nurText(n.message)}</small></span>
            <time dateTime={n.created_at}>{wann(n.created_at)}</time>
            {auf ? <Minus size={20} aria-hidden /> : <Plus size={20} aria-hidden />}
          </button>
          {auf && (
            <div className="anfrage-inhalt">
              {felder.length > 0
                ? <dl>{felder.map((f) => <div key={f.name}><dt>{f.name}</dt><dd>{f.wert}</dd></div>)}</dl>
                : <div className="brief" dangerouslySetInnerHTML={{ __html: sanitizePostHtml(n.message) }} />}
              {verlauf.map((a) => (
                <div key={a.id} className="brief antwort">
                  <small>{nameVon(a.replied_by)}, {wann(a.created_at)}</small>
                  <div dangerouslySetInnerHTML={{ __html: sanitizePostHtml(a.message) }} />
                </div>
              ))}
              {n.done_at && (
                <div className="abhaken">
                  <p>Erledigt am {nachMuster(n.done_at, "d. MMMM")} von {nameVon(n.done_by)}</p>
                  {hasPermission("contacts.reply") && <button type="button" className="knopf hell" disabled={hakeAb.isPending} onClick={() => hakeAb.mutate({ id: n.id, erledigt: false })}>Zurücknehmen</button>}
                </div>
              )}
              {hasPermission("contacts.reply") && (
                <div className="antwortfeld">
                  <ForumEditor value={text} onChange={setText} umfang="knapp" placeholder={`Antwort an ${n.name}`} beschriftung={`Antwort an ${n.name}`} />
                  <p>Anrede und Unterschrift setzt die Mail von selbst. Sie geht im Namen {woerter.organisationGenitiv} raus.</p>
                  <div className="angabe-taten">
                    <button type="button" className="knopf" disabled={sende.isPending || !nurText(text).trim()} onClick={() => sende.mutate(n)}>{sende.isPending ? "Wird gesendet" : "Antwort senden"}</button>
                    {hasPermission("contacts.delete") && !loeschen && <button type="button" className="still" onClick={() => setLoeschen(true)}><Trash2 size={18} aria-hidden />Anfrage löschen</button>}
                  </div>
                  {wartend.includes(n) && (
                    <div className="abhaken">
                      <p>Schon per Mail oder Telefon geklärt?</p>
                      <button type="button" className="knopf hell" disabled={hakeAb.isPending} onClick={() => hakeAb.mutate({ id: n.id, erledigt: true })}><Check size={18} aria-hidden />Erledigt</button>
                    </div>
                  )}
                </div>
              )}
              {loeschen && (
                <Rueckfrage frage={`Anfrage von ${n.name} löschen?`} hinweis="Die Antworten dazu verschwinden mit."
                  onBestaetigen={() => { loesche.mutate(n.id); setOffen(null); setLoeschen(false); }} onAbbrechen={() => setLoeschen(false)} />
              )}
            </div>
          )}
        </article>
      </Wegklappen>
    );
  };

  return (
    <div className="anfragen">
      {wartend.length > 0 ? <div className="anfragenliste">{wartend.map(zeile)}</div> : <p className="erklaert">Alle Anfragen sind erledigt.</p>}
      {erledigt.length > 0 && (
        <section className={`aufklapper${archiv ? " offen" : ""}`}>
          <button type="button" aria-expanded={archiv} onClick={() => setArchiv(!archiv)}>
            <b>Erledigt</b>{!archiv && <small>{erledigt.length === 1 ? "1 Anfrage" : `${erledigt.length} Anfragen`}</small>}{archiv ? <Minus size={20} aria-hidden /> : <Plus size={20} aria-hidden />}
          </button>
          {archiv && (
            <>
              <p className="erklaert">Zwölf Monate nach der letzten Antwort oder dem Abhaken werden Anfragen von selbst gelöscht.</p>
              <div className="anfragenliste">{erledigt.map(zeile)}</div>
            </>
          )}
        </section>
      )}
    </div>
  );
}
