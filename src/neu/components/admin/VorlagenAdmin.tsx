import { useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Minus, Plus, RotateCcw } from "lucide-react";
import { aendereAntragstext, aendereMailvorlage, aufnahmeSchluessel, ladeAntragstextzeilen, ladeMailvorlagen } from "@/daten/aufnahme";
import { useToast } from "@/hooks/use-toast";
import ForumEditor from "@/components/forum/ForumEditorNachgeladen";
import { Rueckfrage } from "@/components/ui/rueckfrage";
import { PlatzhalterMenue, platzhalterDerMail } from "@/neu/components/vorlagen/Platzhalter";

interface MailVorlage {
  key: string; label: string; description: string | null; placeholders: string[]; defaults: Record<string, string>;
  subject: string; eyebrow: string; heading: string; body: string; button_label: string; footnote: string;
}
interface PdfVorlage { key: string; label: string; description: string | null; title: string; body: string; defaults: Record<string, string> }

type Feld = "subject" | "eyebrow" | "heading" | "body" | "button_label" | "footnote";
const FELDER: Record<Exclude<Feld, "body">, { label: string; hinweis?: string }> = {
  subject: { label: "Betreff" },
  eyebrow: { label: "Kleine Zeile darüber", hinweis: "Darf leer bleiben" },
  heading: { label: "Überschrift", hinweis: "Darf leer bleiben" },
  button_label: { label: "Knopf in der Mail", hinweis: "Leer heißt: ohne Knopf" },
  footnote: { label: "Kleingedrucktes", hinweis: "Darf leer bleiben" },
};

/** Die Mails, die die Seite von selbst verschickt. Eine Zeile je Mail; offen ist immer nur eine. */
export default function VorlagenAdmin() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data: vorlagen = [], isLoading } = useQuery({
    queryKey: aufnahmeSchluessel.mailvorlagen(),
    queryFn: (): Promise<MailVorlage[]> => ladeMailvorlagen<MailVorlage["defaults"]>(),
  });
  const speichere = useMutation({
    mutationFn: ({ key, subject, eyebrow, heading, body, button_label, footnote }: MailVorlage) =>
      aendereMailvorlage(key, { subject, eyebrow, heading, body, button_label, footnote }),
    onSuccess: () => { toast({ variant: "erfolg", title: "Gespeichert" }); return qc.invalidateQueries({ queryKey: aufnahmeSchluessel.mailvorlagen() }); },
    meta: { fehler: "Nicht gespeichert" },
  });
  if (isLoading) return null;
  return (
    <>
      <p className="erklaert">Diese Mails verschickt die Seite von selbst. Absender und Anschrift stehen unter „Erscheinungsbild“.</p>
      <Vorlagenliste eintraege={vorlagen} laeuft={speichere.isPending} onSpeichern={(v) => speichere.mutateAsync(v)}>
        {(entwurf, setze, stand) => <Mailformular key={`${entwurf.key}-${stand}`} mail={entwurf} setze={setze} />}
      </Vorlagenliste>
    </>
  );
}

/** Die Texte des Aufnahmeantrags; eingebunden in dessen Verwaltungsmaske. */
export function Antragstexte() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data: texte = [], isLoading } = useQuery({
    queryKey: aufnahmeSchluessel.textzeilen(),
    queryFn: (): Promise<PdfVorlage[]> => ladeAntragstextzeilen<PdfVorlage["defaults"]>(),
  });
  const speichere = useMutation({
    mutationFn: (t: PdfVorlage) => aendereAntragstext(t.key, { title: t.title, body: t.body }),
    onSuccess: () => { toast({ variant: "erfolg", title: "Gespeichert" }); return qc.invalidateQueries({ queryKey: aufnahmeSchluessel.texte() }); },
    meta: { fehler: "Nicht gespeichert" },
  });
  if (isLoading) return null;
  return (
    <Vorlagenliste eintraege={texte} laeuft={speichere.isPending} onSpeichern={(t) => speichere.mutateAsync(t)}>
      {(entwurf, setze) => (
        <div className="angabe-felder">
          <label><span className="feldname">Überschrift</span><input value={entwurf.title} onChange={(e) => setze({ title: e.target.value })} /><small>Darf leer bleiben</small></label>
          <label><span className="feldname">Text</span><textarea rows={8} value={entwurf.body} onChange={(e) => setze({ body: e.target.value })} /><small>Jede Zeile wird ein eigener Absatz, im Formular wie im PDF.</small></label>
        </div>
      )}
    </Vorlagenliste>
  );
}

/** Zeilen zum Aufklappen, jede mit eigenem Entwurf und eigenem Speichern. */
function Vorlagenliste<T extends { key: string; label: string; description: string | null; defaults: Record<string, string> }>({ eintraege, laeuft, onSpeichern, children }: {
  eintraege: T[]; laeuft: boolean; onSpeichern: (t: T) => Promise<unknown>;
  /** `stand` wächst, wenn der Entwurf von außen ersetzt wird; ein Editor muss dann neu anfangen. */
  children: (entwurf: T, setze: (teil: Partial<T>) => void, stand: number) => ReactNode;
}) {
  const [entwurf, setEntwurf] = useState<T | null>(null);
  const [stand, setStand] = useState(0);
  const [frage, setFrage] = useState<"zurueck" | { zu: string } | null>(null);
  const original = eintraege.find((e) => e.key === entwurf?.key);
  const geaendert = !!entwurf && JSON.stringify(entwurf) !== JSON.stringify(original);
  const wechsle = (key: string) => { setFrage(null); setEntwurf(key === entwurf?.key ? null : eintraege.find((e) => e.key === key) ?? null); };

  return (
    <div className="aufklapperliste vorlagen">
      {eintraege.map((e) => {
        const auf = entwurf?.key === e.key;
        return (
          <section key={e.key} className={`aufklapper${auf ? " offen" : ""}`}>
            <button type="button" aria-expanded={auf} onClick={() => (geaendert ? setFrage({ zu: e.key }) : wechsle(e.key))}>
              <b>{e.label}</b>{!auf && e.description && <small>{e.description}</small>}{auf ? <Minus size={20} aria-hidden /> : <Plus size={20} aria-hidden />}
            </button>
            {frage && frage !== "zurueck" && frage.zu === e.key && (
              <div><Rueckfrage frage={`Änderungen an „${entwurf!.label}“ verwerfen?`} bestaetigen="Verwerfen" onBestaetigen={() => wechsle(frage.zu)} onAbbrechen={() => setFrage(null)} /></div>
            )}
            {auf && (
              <div>
                {e.description && <p className="erklaert">{e.description}</p>}
                {children(entwurf, (teil) => setEntwurf((v) => v && { ...v, ...teil }), stand)}
                {frage === "zurueck"
                  ? <Rueckfrage frage="Den ursprünglichen Text zurückholen?" hinweis="Gespeichert wird erst mit „Speichern“." bestaetigen="Ja, zurückholen"
                      onBestaetigen={() => { setFrage(null); setEntwurf({ ...entwurf, ...e.defaults }); setStand(stand + 1); }} onAbbrechen={() => setFrage(null)} />
                  : <div className="angabe-taten">
                      <button type="button" className="knopf" disabled={!geaendert || laeuft} onClick={() => onSpeichern(entwurf)}>Speichern</button>
                      <button type="button" className="still" onClick={() => setFrage("zurueck")}><RotateCcw size={18} aria-hidden />Ursprünglicher Text</button>
                    </div>}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

/** Felder einer Mail in der Reihenfolge, in der sie auch in der Mail stehen. */
function Mailformular({ mail, setze }: { mail: MailVorlage; setze: (teil: Partial<MailVorlage>) => void }) {
  const [ziel, setZiel] = useState<Feld>("body");
  const [einfuegung, setEinfuegung] = useState<{ html: string; nonce: number }>();
  const stelle = useRef<HTMLInputElement | null>(null);
  const { eigene, ueberall } = platzhalterDerMail(mail.key, mail.placeholders);

  const fuegeEin = (name: string) => {
    const text = `{{${name}}}`;
    if (ziel === "body") return setEinfuegung((v) => ({ html: text, nonce: (v?.nonce ?? 0) + 1 }));
    const feld = stelle.current!;
    const von = feld.selectionStart ?? feld.value.length, bis = feld.selectionEnd ?? von;
    setze({ [ziel]: feld.value.slice(0, von) + text + feld.value.slice(bis) });
    requestAnimationFrame(() => { feld.focus(); feld.setSelectionRange(von + text.length, von + text.length); });
  };
  const zeile = (feld: Exclude<Feld, "body">) => (
    <label><span className="feldname">{FELDER[feld].label}</span>
      <input value={mail[feld] ?? ""} onFocus={(e) => { stelle.current = e.target; setZiel(feld); }} onChange={(e) => setze({ [feld]: e.target.value })} />
      {FELDER[feld].hinweis && <small>{FELDER[feld].hinweis}</small>}
    </label>
  );
  return (
    <div className="angabe-felder">
      <PlatzhalterMenue eigene={eigene} ueberall={ueberall} ziel={ziel === "body" ? "Text" : FELDER[ziel].label} onWahl={fuegeEin} />
      {zeile("subject")}
      <div className="zwei">{zeile("eyebrow")}{zeile("heading")}</div>
      <div className="mailtext" onFocus={() => setZiel("body")}><span className="feldname">Text</span>
        <ForumEditor value={mail.body} onChange={(body) => setze({ body })} umfang="knapp" beschriftung="Text der Mail" insert={einfuegung} einfuegenAmCursor />
      </div>
      <div className="zwei">{zeile("button_label")}{zeile("footnote")}</div>
    </div>
  );
}
