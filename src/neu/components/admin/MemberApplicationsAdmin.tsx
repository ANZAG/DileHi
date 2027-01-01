import { useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Minus, Plus } from "lucide-react";
import EinladungWeitergeben, { type EinladungsAntwort } from "@/components/admin/EinladungWeitergeben";
import { aufnahmeSchluessel, entscheideAntrag, ladeAntraege, type Antrag } from "@/daten/aufnahme";
import { mitgliedSchluessel } from "@/daten/mitglieder";
import { useAuth } from "@/hooks/useAuth";
import { useDefaultRole } from "@/hooks/useDefaultRole";
import { useModule } from "@/hooks/useModule";
import { useToast } from "@/hooks/use-toast";
import { tageBis } from "@/lib/datum";
import { nachMuster } from "@/lib/datumsmuster";
import { invokeFunction } from "@/lib/functionError";
import { moduleOn } from "@/lib/module";
import { Antragsangaben } from "@/neu/components/antraege/Antragsangaben";
import { Antragsfrage, type Schritt } from "@/neu/components/antraege/Antragsfrage";
import { DEBATTENTAGE, useDebatten, type Stufe } from "@/neu/components/antraege/debatte";

const mehrzahl = (n: number, eins: string, viele: string) => `${n} ${n === 1 ? eins : viele}`;
const vor = (zeitpunkt: string) => {
  const tage = -tageBis(zeitpunkt);
  return tage <= 0 ? "Heute" : tage === 1 ? "Gestern" : `Vor ${tage} Tagen`;
};
const nameVon = (a: Antrag) => `${a.first_name} ${a.last_name}`;

const ABSCHNITTE: { stufe: Stufe; titel: string; hinweis: string }[] = [
  { stufe: "neu", titel: "Neu eingegangen", hinweis: "Prüfen und zur Debatte stellen" },
  { stufe: "debatte", titel: "In der Debatte", hinweis: `Alle Mitglieder beraten und stimmen ab, ${DEBATTENTAGE} Tage` },
  { stufe: "entscheiden", titel: "Zu entscheiden", hinweis: "Die Mitglieder haben abgestimmt" },
];

/**
 * Mitgliedsanträge vom Eingang bis zur Entscheidung: Der Vorstand stellt einen
 * Antrag zur Debatte, die Mitglieder stimmen ab, danach nimmt der Vorstand auf
 * oder lehnt ab. Jeder Schritt sitzt in der Zeile des Antrags. Ohne das Recht
 * für Abstimmungen entscheidet der Vorstand gleich.
 */
export default function MemberApplicationsAdmin() {
  const defaultRole = useDefaultRole();
  const { user, hasPermission } = useAuth();
  const { data: module } = useModule();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [offen, setOffen] = useState<string | null>(null);
  const [frage, setFrage] = useState<{ id: string; schritt: Schritt } | null>(null);
  const [einladung, setEinladung] = useState<{ email: string; link: string; grund: string | null } | null>(null);
  const [archiv, setArchiv] = useState(false);
  const mitDebatte = hasPermission("elections.manage") && moduleOn(module, "elections");

  const { data: antraege, isLoading } = useQuery({ queryKey: aufnahmeSchluessel.antraege(), queryFn: ladeAntraege });
  const d = useDebatten(antraege ?? []);

  const nimmAuf = useMutation({
    mutationFn: async (a: Antrag) => {
      // Die Edge Function erzeugt auch das PDF, füllt das Profil vor und hängt den Antrag an das Mitglied.
      const antwort = await invokeFunction<EinladungsAntwort>("invite-member", { body: { email: a.email, role: defaultRole, applicationId: a.id } });
      await entscheideAntrag(a.id, { status: "approved", von: user?.id });
      return antwort;
    },
    onSuccess: (antwort, a) => {
      // Ging die Mail nicht raus, bleibt der Link stehen, bis er weitergegeben ist. Er wird nicht noch einmal erzeugt.
      const link = antwort?.einladung;
      setEinladung(link ? { email: a.email, link, grund: antwort.mailFehler ?? null } : null);
      toast({
        variant: "erfolg", title: `${nameVon(a)} ist aufgenommen`,
        description: link ? "Die Einladung ging nicht raus. Der Link steht oben zum Weitergeben." : "Die Einladung ist unterwegs, der Antrag liegt als PDF beim Mitglied.",
      });
      setFrage(null);
      void qc.invalidateQueries({ queryKey: mitgliedSchluessel.liste() });
      return qc.invalidateQueries({ queryKey: aufnahmeSchluessel.antraege() });
    },
    meta: { fehler: "Nicht aufgenommen" },
  });
  const lehneAb = useMutation({
    mutationFn: ({ a, notiz }: { a: Antrag; notiz: string }) => entscheideAntrag(a.id, { status: "rejected", von: user?.id, vermerk: notiz || null }),
    onSuccess: () => {
      toast({ title: "Antrag abgelehnt" });
      setFrage(null);
      return qc.invalidateQueries({ queryKey: aufnahmeSchluessel.antraege() });
    },
    meta: { fehler: "Nicht abgelehnt" },
  });

  if (isLoading || !antraege) return null;

  const tue = (a: Antrag, schritt: Schritt, text: string) => {
    if (schritt === "aufnehmen") nimmAuf.mutate(a);
    else if (schritt === "ablehnen") lehneAb.mutate({ a, notiz: text });
    else d.stelle.mutate({ antragId: a.id, vorstellung: text }, {
      onSuccess: () => {
        toast({ variant: "erfolg", title: `${nameVon(a)} steht zur Debatte`, description: "Gespräch und Abstimmung sind für alle offen." });
        setFrage(null);
      },
    });
  };

  const stand = (a: Antrag, stufe: Stufe) => {
    if (stufe === "neu") return `${vor(a.created_at)}, ${a.city}`;
    if (stufe === "debatte") {
      const tage = d.tageOffen(a);
      return `${d.abgegeben(a)} von ${d.berechtigte(a)} haben abgestimmt, ${tage ? `noch ${mehrzahl(tage, "Tag", "Tage")}` : "die Frist ist um"}`;
    }
    if (stufe === "entscheiden") {
      const { ja, nein, enthaltung } = d.auszaehlung(a);
      return `${ja} Ja, ${nein} Nein, ${mehrzahl(enthaltung, "Enthaltung", "Enthaltungen")}. ${ja > nein ? "Mehrheit dafür" : ja === nein ? "Keine Mehrheit" : "Mehrheit dagegen"}`;
    }
    return `${a.status === "approved" ? "Aufgenommen" : "Abgelehnt"}${a.reviewed_at ? ` am ${nachMuster(a.reviewed_at, "d. MMMM yyyy")}` : ""}`;
  };

  const taten = (a: Antrag, stufe: Stufe) => {
    const frageNach = (schritt: Schritt) => () => setFrage({ id: a.id, schritt });
    if (stufe === "neu" && mitDebatte) return <button type="button" className="knopf" onClick={frageNach("debatte")}>Zur Debatte stellen</button>;
    if (stufe === "debatte") return mitDebatte && d.tageOffen(a) === 0
      ? <button type="button" className="knopf" disabled={d.beende.isPending} onClick={() => d.beende.mutate(a.id)}>Auszählen</button> : null;
    if (stufe === "fertig") return null;
    return (
      <>
        <button type="button" className="knopf hell" onClick={frageNach("ablehnen")}>Ablehnen</button>
        <button type="button" className="knopf" onClick={frageNach("aufnehmen")}>Aufnehmen</button>
      </>
    );
  };

  const zeile = (a: Antrag, stufe: Stufe) => {
    const auf = offen === a.id, fragt = frage?.id === a.id;
    return (
      <li key={a.id} className={`antrag${auf ? " offen" : ""}`}>
        <div className="antrag-zeile">
          <button type="button" className="wer" aria-expanded={auf} onClick={() => setOffen(auf ? null : a.id)}>
            {auf ? <Minus size={20} aria-hidden /> : <Plus size={20} aria-hidden />}
            <span><b>{nameVon(a)}</b><small>{stand(a, stufe)}</small>
              {stufe === "debatte" && <i className="stand" style={{ "--teil": `${(100 * d.abgegeben(a)) / (d.berechtigte(a) || 1)}%` } as CSSProperties} />}
            </span>
          </button>
          {!fragt && <span className="taten">{taten(a, stufe)}</span>}
        </div>
        {fragt && (
          <Antragsfrage key={frage.schritt} schritt={frage.schritt} name={nameVon(a)} laeuft={d.stelle.isPending || nimmAuf.isPending || lehneAb.isPending}
            onTun={(text) => tue(a, frage.schritt, text)} onAbbrechen={() => setFrage(null)} />
        )}
        {auf && (
          <Antragsangaben antrag={a}>
            <p className="antrag-wege">
              {a.thread_id && <Link to={`/intern/forum/thema/${a.thread_id}`}>Zum Gespräch</Link>}
              {stufe === "debatte" && mitDebatte && d.tageOffen(a) > 0 && <button type="button" disabled={d.beende.isPending} onClick={() => d.beende.mutate(a.id)}>Vorzeitig auszählen</button>}
              {stufe === "neu" && mitDebatte && (
                <>
                  <button type="button" onClick={() => setFrage({ id: a.id, schritt: "aufnehmen" })}>Ohne Debatte aufnehmen</button>
                  <button type="button" className="rot" onClick={() => setFrage({ id: a.id, schritt: "ablehnen" })}>Ohne Debatte ablehnen</button>
                </>
              )}
            </p>
          </Antragsangaben>
        )}
      </li>
    );
  };

  const fertige = antraege.filter((a) => a.status !== "pending");
  return (
    <div className="antraege">
      {einladung && <EinladungWeitergeben {...einladung} />}
      {fertige.length === antraege.length && <p className="erklaert">Zurzeit wartet kein Antrag. Neue stehen hier, sobald jemand das Formular abschickt.</p>}
      {ABSCHNITTE.map(({ stufe, titel, hinweis }) => {
        const hier = antraege.filter((a) => d.stufe(a) === stufe);
        return hier.length > 0 && (
          <section key={stufe}>
            <h3>{titel}<small>{stufe === "neu" && !mitDebatte ? "Prüfen und entscheiden" : hinweis}</small></h3>
            <ul>{hier.map((a) => zeile(a, stufe))}</ul>
          </section>
        );
      })}
      {fertige.length > 0 && (
        <section className={`aufklapper${archiv ? " offen" : ""}`}>
          <button type="button" aria-expanded={archiv} onClick={() => setArchiv(!archiv)}>
            <b>Entschieden</b>{!archiv && <small>{mehrzahl(fertige.length, "Antrag", "Anträge")}</small>}{archiv ? <Minus size={20} aria-hidden /> : <Plus size={20} aria-hidden />}
          </button>
          {archiv && <ul>{fertige.map((a) => zeile(a, "fertig"))}</ul>}
        </section>
      )}
      <p className="antrag-formular"><a href="/mitglied-werden" target="_blank" rel="noopener noreferrer">Formular „Mitglied werden“ ansehen<ExternalLink size={16} aria-hidden /></a></p>
    </div>
  );
}
