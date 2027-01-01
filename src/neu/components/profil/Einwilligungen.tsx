import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Feld } from "@/components/ui/feld";
import { Input } from "@/components/ui/input";
import { Rueckfrage } from "@/components/ui/rueckfrage";
import { useAuth } from "@/hooks/useAuth";
import { istMinderjaehrig } from "@/lib/einwilligungen";
import { datumDe } from "@/lib/datum";
import {
  einwilligungSchluessel, ladeGeburtsdatum, ladeMeineEinwilligungen, ladeMeineNotfallkontakte, legeNotfallkontaktAn,
  loescheNotfallkontakt, speichereEinwilligung, useEinwilligungsArten,
} from "@/daten/einwilligungen";

/** Die eigenen Einwilligungen mit ihrer Art, dazu die Zahl der noch offenen. */
export function useMeineEinwilligungen(an: boolean) {
  const { user } = useAuth();
  const { data: arten = [], isSuccess: artenDa } = useEinwilligungsArten();
  const { data: meine = [], isSuccess } = useQuery({
    queryKey: einwilligungSchluessel.meine(user?.id), queryFn: () => ladeMeineEinwilligungen(user!.id), enabled: !!user && an,
  });
  const liste = arten.filter((a) => a.is_active).map((art) => ({ art, eintrag: meine.find((m) => m.type_id === art.id) }));
  return { liste, offen: artenDa && isSuccess ? liste.filter((e) => !e.eintrag).length : 0 };
}

/**
 * Jede Einwilligung mit vollem Wortlaut und zwei gleichwertigen Antworten:
 * Nein ist keine schlechtere Antwort als Ja. Ohne Entscheidung ist keine
 * vorausgewählt.
 */
export default function Einwilligungen() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const { liste } = useMeineEinwilligungen(true);
  const { data: geburtsdatum } = useQuery({
    queryKey: einwilligungSchluessel.geburtsdatum(user?.id), queryFn: () => ladeGeburtsdatum(user!.id), enabled: !!user,
  });
  const minderjaehrig = istMinderjaehrig(geburtsdatum);
  const [erziehungsberechtigt, setErziehungsberechtigt] = useState("");
  const entscheiden = useMutation({
    mutationFn: ({ typeId, granted }: { typeId: string; granted: boolean }) => speichereEinwilligung({
      user_id: user!.id, type_id: typeId, granted, guardian_name: minderjaehrig ? erziehungsberechtigt.trim() || null : null,
    }),
    onSuccess: () => qc.invalidateQueries({ queryKey: einwilligungSchluessel.alle }),
    meta: { fehler: "Nicht gespeichert" },
  });
  const gesperrt = entscheiden.isPending || (minderjaehrig && !erziehungsberechtigt.trim());
  if (liste.length === 0) return null;

  return (
    <section data-tour="profil-einwilligungen" data-angabe="einwilligungen" className="profil-gruppe">
      <h3>Einwilligungen</h3>
      <p>Freiwillig und jederzeit änderbar. Eine Änderung gilt ab sofort, nicht rückwirkend.</p>
      {minderjaehrig && (
        <div className="angabe-felder">
          <Feld label="Du bist noch nicht volljährig. Name der erziehungsberechtigten Person, die entscheidet">
            <Input value={erziehungsberechtigt} onChange={(e) => setErziehungsberechtigt(e.target.value)} />
          </Feld>
        </div>
      )}
      <ul className="einwilligungen">
        {liste.map(({ art, eintrag }) => (
          <li key={art.id}>
            <div>
              <b>{art.label}</b>
              <p>{art.text}</p>
              <small>{eintrag ? `${eintrag.granted ? "Eingewilligt" : "Nicht eingewilligt"} am ${datumDe(eintrag.decided_at.slice(0, 10))}${eintrag.guardian_name ? ` durch ${eintrag.guardian_name}` : ""}` : "Noch nicht entschieden"}</small>
            </div>
            <div className="umschalter" role="group" aria-label={art.label}>
              {([[false, "Nein"], [true, "Ja"]] as const).map(([granted, wort]) => (
                <button key={wort} type="button" aria-pressed={eintrag?.granted === granted} disabled={gesperrt}
                  onClick={() => { if (eintrag?.granted !== granted) entscheiden.mutate({ typeId: art.id, granted }); }}>{wort}</button>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function useNotfallkontakte(an: boolean) {
  const { user } = useAuth();
  return useQuery({ queryKey: einwilligungSchluessel.kontakteVon(user?.id), queryFn: () => ladeMeineNotfallkontakte(user!.id), enabled: !!user && an });
}

/** Wen die Leitung einer Veranstaltung anruft, wenn dem Mitglied etwas passiert. */
export function Notfallkontakt({ offen, setOffen }: { offen: string | null; setOffen: (id: string | null) => void }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const { data: kontakte = [] } = useNotfallkontakte(true);
  const leer = { name: "", phone: "", relation: "" };
  const [neu, setNeu] = useState(leer);
  const [weg, setWeg] = useState<string | null>(null);
  const auf = offen === "notfall";
  const neuLaden = () => qc.invalidateQueries({ queryKey: einwilligungSchluessel.kontakte() });
  const speichern = useMutation({
    mutationFn: () => legeNotfallkontaktAn({ user_id: user!.id, name: neu.name.trim(), phone: neu.phone.trim(), relation: neu.relation.trim() || null }),
    onSuccess: () => { setNeu(leer); setOffen(null); neuLaden(); },
    meta: { fehler: "Nicht gespeichert" },
  });
  const loeschen = useMutation({ mutationFn: loescheNotfallkontakt, onSuccess: neuLaden, meta: { fehler: "Nicht gelöscht" } });
  const feld = (k: keyof typeof leer, label: string, typ = "text") => (
    <div><Feld label={label}><Input type={typ} value={neu[k]} onChange={(e) => setNeu({ ...neu, [k]: e.target.value })} /></Feld></div>
  );

  if (!auf) {
    return (
      <button type="button" className="angabe" data-angabe="notfall" onClick={() => setOffen("notfall")}>
        <span>Im Notfall anrufen</span>
        {kontakte.length ? <b>{kontakte.map((k) => <i key={k.id}>{k.name}{k.relation && ` (${k.relation})`}, <span className="halt">{k.phone}</span></i>)}</b> : <b className="nochleer">Noch leer</b>}
        <Plus size={20} aria-hidden /><span className="sr-only">ändern</span>
      </button>
    );
  }
  return (
    <form className="angabe-offen" data-angabe="notfall" onSubmit={(e) => { e.preventDefault(); speichern.mutate(); }}>
      <h3>Im Notfall anrufen</h3>
      <p>Sichtbar nur für dich, die Leitung von Veranstaltungen, zu denen du zugesagt hast, und die Verwaltung.</p>
      {kontakte.map((k) => weg === k.id ? (
        <Rueckfrage key={k.id} frage={`${k.name} löschen?`} hinweis="Im Notfall ruft dann niemand mehr dort an." beschaeftigt={loeschen.isPending}
          onBestaetigen={() => { setWeg(null); loeschen.mutate(k.id); }} onAbbrechen={() => setWeg(null)} />
      ) : (
        <p key={k.id} className="kontaktzeile">
          <span>{k.name}{k.relation && ` (${k.relation})`}, <a href={`tel:${k.phone}`}>{k.phone}</a></span>
          <button type="button" aria-label={`${k.name} löschen`} onClick={() => setWeg(k.id)}><Trash2 size={18} /></button>
        </p>
      ))}
      <div className="angabe-felder zwei">{feld("name", kontakte.length ? "Name (weitere Person)" : "Name")}{feld("phone", "Telefon", "tel")}{feld("relation", "Beziehung (freiwillig)")}</div>
      <div className="angabe-taten">
        <Button type="submit" disabled={!neu.name.trim() || !neu.phone.trim() || speichern.isPending}>Speichern</Button>
        <Button type="button" variant="outline" onClick={() => { setNeu(leer); setOffen(null); }}>{kontakte.length ? "Fertig" : "Abbrechen"}</Button>
      </div>
    </form>
  );
}
