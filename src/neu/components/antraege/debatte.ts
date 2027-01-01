import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { aufnahmeSchluessel, stelleZurDebatte, zaehleAus, type Antrag } from "@/daten/aufnahme";
import { forumSchluessel } from "@/daten/forum";
import { ladeAbstimmungen, ladeErgebnisse, ladeStimmberechtigte, wahlSchluessel } from "@/daten/wahlen";

export type Auszaehlung = { ja: number; nein: number; enthaltung: number };
/** Wo ein Antrag steht: eingegangen, bei den Mitgliedern, zurück beim Vorstand oder entschieden. */
export type Stufe = "neu" | "debatte" | "entscheiden" | "fertig";

/** So lange stimmen die Mitglieder ab; die Frist setzt die Datenbank. */
export const DEBATTENTAGE = 7;
const TAG = 86_400_000;
/** So oft wird nachgesehen, wie viele schon abgestimmt haben. */
const TAKT = 15_000;

/** Alles, was die Anträge über ihre Abstimmungen wissen müssen. */
export function useDebatten(antraege: Antrag[]) {
  const qc = useQueryClient();
  const enabled = antraege.some((a) => a.election_id);
  const { data: wahlen = [] } = useQuery({ queryKey: wahlSchluessel.abstimmungen(), queryFn: ladeAbstimmungen, enabled });
  const { data: ergebnisse = [] } = useQuery({ queryKey: wahlSchluessel.ergebnisse(), queryFn: ladeErgebnisse, enabled, refetchInterval: TAKT });
  const { data: stimmrechte = [] } = useQuery({ queryKey: wahlSchluessel.stimmberechtigte(), queryFn: ladeStimmberechtigte, enabled });

  const wahlZu = (a: Antrag) => wahlen.find((w) => w.id === a.election_id);
  const stufe = (a: Antrag): Stufe => {
    if (a.status !== "pending") return "fertig";
    // Wird die Abstimmung gelöscht, steht der Antrag wieder am Anfang.
    if (!a.election_id) return "neu";
    return wahlZu(a)?.status === "closed" ? "entscheiden" : "debatte";
  };
  const tageOffen = (a: Antrag) => {
    const ende = wahlZu(a)?.ends_at;
    return ende ? Math.max(0, Math.ceil((Date.parse(ende) - Date.now()) / TAG)) : DEBATTENTAGE;
  };
  const auszaehlung = (a: Antrag): Auszaehlung => {
    const zahl = (name: string) => Number(ergebnisse.find((e) => e.election_id === a.election_id && e.candidate_name === name)?.vote_count ?? 0);
    return { ja: zahl("Ja"), nein: zahl("Nein"), enthaltung: zahl("Enthaltung") };
  };
  const abgegeben = (a: Antrag) => Object.values(auszaehlung(a)).reduce((summe, n) => summe + n, 0);
  const berechtigte = (a: Antrag) => {
    const thema = wahlZu(a)?.group_id;
    return stimmrechte.filter((s) => s.group_id === thema).reduce((summe, s) => summe + s.vote_count, 0);
  };

  const neuLaden = () => Promise.all([aufnahmeSchluessel.antraege(), wahlSchluessel.alle, forumSchluessel.alle]
    .map((queryKey) => qc.invalidateQueries({ queryKey })));
  const stelle = useMutation({
    mutationFn: ({ antragId, vorstellung }: { antragId: string; vorstellung: string }) => stelleZurDebatte(antragId, vorstellung),
    onSuccess: neuLaden,
    meta: { fehler: "Nicht zur Debatte gestellt" },
  });
  const beende = useMutation({ mutationFn: zaehleAus, onSuccess: neuLaden, meta: { fehler: "Nicht ausgezählt" } });

  return { stufe, tageOffen, auszaehlung, abgegeben, berechtigte, stelle, beende };
}
