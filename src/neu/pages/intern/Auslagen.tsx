import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, FileImage, Plus, Trash2, Wallet } from "lucide-react";
import { Seitenkopf } from "@/neu/components/intern/Seitenkopf";
import { Rueckfrage, RueckfrageMitGrund } from "@/components/ui/rueckfrage";
import { auslagenSchluessel, entscheideAuslage, ladeAlleAuslagenTermine, ladeMeineAuslagen, loescheAuslage, type AuslagenTermin } from "@/daten/auslagen";
import { useMitgliederverzeichnis } from "@/daten/mitglieder";
import { useAuth } from "@/hooks/useAuth";
import { useDateiOeffnen } from "@/hooks/useDateiOeffnen";
import { entferneDateien } from "@/daten/ablage";
import { euro } from "@/lib/geld";
import type { Auslage } from "@/lib/auslagen";
import { EINBLENDEN_SEITE } from "@/lib/einblenden";
import { SEITE } from "@/lib/layout";
import AuslageEinreichen from "@/neu/components/kasse/AuslageEinreichen";
import Auslagenliste from "@/neu/components/kasse/Auslagenliste";
import Pauschalen from "@/neu/components/kasse/Pauschalen";
import { useAuslagenDerAnderen, useAuslagensicht } from "@/neu/components/kasse/auslagensicht";
import { summe } from "@/neu/components/kasse/gruppen";

type Ansicht = "meine" | "alle" | "pauschalen";
const EIN_JAHR = 365 * 24 * 60 * 60 * 1000;

/**
 * Auslagen einreichen, prüfen und erstatten.
 *
 * Jedes Mitglied sieht nur die eigenen. Wer eine Veranstaltung leitet oder dort
 * die Küche macht, sieht dazu deren Auslagen; Kasse und Vorstand sehen alle und
 * entscheiden darüber.
 */
export default function Auslagen() {
  const { user } = useAuth();
  const [suche, setSuche] = useSearchParams();
  const [formular, setFormular] = useState(false);
  const sicht = useAuslagensicht();
  const { data: andere = [] } = useAuslagenDerAnderen(sicht);
  const { data: verzeichnis = [] } = useMitgliederverzeichnis();
  const { data: termine = [] } = useQuery({
    queryKey: auslagenSchluessel.alleTermine(), queryFn: ladeAlleAuslagenTermine,
  });
  const { data: meine = [] } = useQuery({
    queryKey: auslagenSchluessel.meine(user?.id), queryFn: () => ladeMeineAuslagen(user!.id), enabled: !!user,
  });

  const mehr = sicht.alles || sicht.veranstaltungen.length > 0;
  const gewuenscht = suche.get("ansicht") as Ansicht | null;
  const ansicht: Ansicht = gewuenscht === "alle" && mehr ? "alle" : gewuenscht === "pauschalen" && sicht.alles ? "pauschalen" : "meine";
  const zuTun = andere.filter((a) => a.status === "submitted" || a.status === "approved").length;
  const nameVon = useMemo(() => {
    const namen = new Map(verzeichnis.map((m) => [m.id, m.display_name]));
    return (id: string | null) => (id === null ? "Gelöschtes Mitglied" : namen.get(id) ?? "Mitglied");
  }, [verzeichnis]);
  const ansichten: [Ansicht, string, number?][] = [
    ["meine", "Meine"],
    ...(mehr ? [["alle", sicht.alles ? "Alle" : "Meine Veranstaltungen", sicht.alles ? zuTun : 0] as [Ansicht, string, number]] : []),
    ...(sicht.alles ? [["pauschalen", "Pauschalen"] as [Ansicht, string]] : []),
  ];

  return (
    <div className={SEITE}>
      <div className={EINBLENDEN_SEITE}>
        <Seitenkopf
          titel="Auslagen"
          untertitel="Was du für den Verein bezahlt hast, bekommst du mit Beleg erstattet."
          aktion={!formular && ansicht === "meine" && <button type="button" className="knopf" onClick={() => setFormular(true)}><Plus size={18} aria-hidden /> Auslage einreichen</button>}
        />
        {ansichten.length > 1 && (
          <div className="umschalter auslagen-ansicht" role="group" aria-label="Ansicht">
            {ansichten.map(([wert, name, offen]) => (
              <button key={wert} type="button" aria-pressed={ansicht === wert} onClick={() => { setFormular(false); setSuche(wert === "meine" ? {} : { ansicht: wert }, { replace: true }); }}>
                {name}{!!offen && <span>{offen}</span>}
              </button>
            ))}
          </div>
        )}
        {formular && <AuslageEinreichen termine={termine.filter((t) => Date.parse(t.start_date) > Date.now() - EIN_JAHR)} onFertig={() => setFormular(false)} />}
        {ansicht === "meine" && !formular && <Meine auslagen={meine} nameVon={nameVon} termine={termine} />}
        {ansicht === "alle" && <Andere key={String(sicht.alles)} auslagen={andere} darfEntscheiden={sicht.alles} nameVon={nameVon} termine={termine} />}
        {ansicht === "pauschalen" && <Pauschalen />}
      </div>
    </div>
  );
}

interface Listenprops { auslagen: Auslage[]; nameVon: (id: string | null) => string; termine: AuslagenTermin[] }

/** Öffnet einen Beleg über eine Adresse, die nur kurz gilt. */
function Beleg({ a }: { a: Auslage }) {
  const oeffneDatei = useDateiOeffnen();
  if (!a.receipt_path) return null;
  return <button type="button" className="rund" aria-label={`Beleg zu „${a.title}“ ansehen`} title="Beleg ansehen" onClick={() => oeffneDatei("receipts", a.receipt_path!)}><FileImage size={19} /></button>;
}

function Meine({ auslagen, ...umfeld }: Listenprops) {
  const qc = useQueryClient();
  const [weg, setWeg] = useState<string | null>(null);
  const zurueckziehen = useMutation({
    mutationFn: async (a: Auslage) => {
      await loescheAuslage(a.id);
      if (a.receipt_path) await entferneDateien("receipts", [a.receipt_path]);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: auslagenSchluessel.alle }),
    meta: { fehler: "Nicht zurückgezogen" },
  });
  const offen = auslagen.filter((a) => a.status === "submitted" || a.status === "approved");
  return (
    <>
      {offen.length > 0 && <p className="auslagen-stand">Du bekommst noch <b>{euro(summe(offen))}</b>.</p>}
      <Auslagenliste
        {...umfeld} auslagen={auslagen} kasse={false}
        knoepfe={(a) => <>
          <Beleg a={a} />
          {a.status === "submitted" && <button type="button" className="rund" aria-label={`„${a.title}“ zurückziehen`} title="Zurückziehen" aria-expanded={weg === a.id} onClick={() => setWeg(weg === a.id ? null : a.id)}><Trash2 size={19} /></button>}
        </>}
        darunter={(a) => weg === a.id && (
          <Rueckfrage
            className="frage" frage={`„${a.title}“ über ${euro(a.amount)} zurückziehen?`} hinweis={a.receipt_path ? "Der Beleg wird mitgelöscht." : undefined}
            bestaetigen="Ja, zurückziehen" onBestaetigen={() => { setWeg(null); zurueckziehen.mutate(a); }} onAbbrechen={() => setWeg(null)}
          />
        )}
      />
    </>
  );
}

function Andere({ auslagen, darfEntscheiden, ...umfeld }: Listenprops & { darfEntscheiden: boolean }) {
  const qc = useQueryClient();
  const [ablehnen, setAblehnen] = useState<string | null>(null);
  const entscheide = useMutation({
    mutationFn: ({ a, status, grund }: { a: Auslage; status: Auslage["status"]; grund?: string | null }) => entscheideAuslage(a.id, status, grund),
    onSuccess: () => qc.invalidateQueries({ queryKey: auslagenSchluessel.alle }),
    meta: { fehler: "Nicht geändert" },
  });
  return (
    <Auslagenliste
      {...umfeld} auslagen={auslagen} kasse={darfEntscheiden} mitNamen gruppe={darfEntscheiden ? "stand" : "termin"}
      knoepfe={(a) => <>
        <Beleg a={a} />
        {darfEntscheiden && a.status === "submitted" && <>
          <button type="button" className="ablehnen" aria-label={`„${a.title}“ ablehnen`} aria-expanded={ablehnen === a.id} onClick={() => setAblehnen(ablehnen === a.id ? null : a.id)}>Ablehnen</button>
          <button type="button" className="tipp" aria-label={`„${a.title}“ genehmigen`} onClick={() => entscheide.mutate({ a, status: "approved" })}><Check aria-hidden /> Genehmigen</button>
        </>}
        {darfEntscheiden && a.status === "approved" && <button type="button" className="tipp" aria-label={`„${a.title}“ als erstattet eintragen`} onClick={() => entscheide.mutate({ a, status: "paid" })}><Wallet aria-hidden /> Erstattet</button>}
      </>}
      darunter={(a) => ablehnen === a.id && (
        <RueckfrageMitGrund
          className="frage" frage={`Warum wird „${a.title}“ abgelehnt?`} hinweis="Das Mitglied sieht diesen Vermerk." bestaetigen="Ablehnen" beschaeftigt={entscheide.isPending}
          onBestaetigen={(grund) => { setAblehnen(null); entscheide.mutate({ a, status: "rejected", grund: grund || null }); }} onAbbrechen={() => setAblehnen(null)}
        />
      )}
    />
  );
}
