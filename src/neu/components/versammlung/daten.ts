import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { Ankuendigung } from "@/daten/ankuendigungen";
import { ladeVeranstaltungen, veranstaltungSchluessel, type Veranstaltung } from "@/daten/veranstaltungen";
import { ladeVersammlungen, versammlungSchluessel } from "@/daten/versammlungen";
import { ladeAbstimmungen, ladeStimmberechtigteVon, ladeThemen, wahlSchluessel } from "@/daten/wahlen";
import { tageBis } from "@/lib/datum";
import { useNamen } from "@/neu/components/Themen";
import { istVersammlung } from "@/neu/components/versammlung/stand";

/** Thema, Abstimmungen in ihrer Reihenfolge und Stimmrechte zu einer Versammlung. */
export function useVersammlung(termin: Veranstaltung) {
  const namen = useNamen();
  const { data: versammlungen = [] } = useQuery({ queryKey: versammlungSchluessel.liste(), queryFn: ladeVersammlungen });
  const { data: themen = [] } = useQuery({ queryKey: wahlSchluessel.themen(), queryFn: ladeThemen });
  const thema = themen.find((t) => t.event_id === termin.id);
  const { data: stimmen = [] } = useQuery({
    queryKey: wahlSchluessel.stimmberechtigteVon(thema?.id ?? ""), queryFn: () => ladeStimmberechtigteVon(thema!.id), enabled: !!thema,
  });
  const { data: abstimmungen = [] } = useQuery({ queryKey: wahlSchluessel.abstimmungen(), queryFn: ladeAbstimmungen });
  const wahlen = abstimmungen.filter((a) => thema && a.group_id === thema.id).sort((a, b) => a.created_at.localeCompare(b.created_at));
  return { verlauf: versammlungen.find((v) => v.event_id === termin.id), thema, stimmen, wahlen, namen };
}

/** Die Einladung, mit der ein Termin verknüpft ist, sonst die jüngste Ankündigung einer Versammlung aus dem halben Jahr davor. */
export const einladungZu = (termin: Pick<Veranstaltung, "id" | "start_date">, ankuendigungen: Ankuendigung[]) =>
  ankuendigungen.find((a) => a.event_id === termin.id) ?? ankuendigungen.find((a) => {
    const abstand = tageBis(termin.start_date, new Date(a.created_at));
    return !a.event_id && istVersammlung(a.title) && abstand >= 0 && abstand < 180;
  });

/** Danach gibt ein nie unterschriebenes Protokoll den Platz für die nächste Versammlung frei. */
const HOECHSTENS_TAGE = 90;

/** Der nächste Termin, der eine Versammlung ist, und die Ankündigung, die dazu einlädt. */
export function useNaechsteVersammlung(ankuendigungen: Ankuendigung[]) {
  const { data: termine = [], isSuccess: termineDa } = useQuery({ queryKey: veranstaltungSchluessel.liste(), queryFn: ladeVeranstaltungen });
  const { data: versammlungen = [] } = useQuery({ queryKey: versammlungSchluessel.liste(), queryFn: ladeVersammlungen });
  const heute = new Date().setHours(0, 0, 0, 0);
  // Eine eröffnete Versammlung bleibt stehen, bis ihr Protokoll unterschrieben ist, auch wenn ihr Tag vorbei ist.
  const laufende = versammlungen.find((v) => !v.signed_at && -tageBis(v.opened_at) < HOECHSTENS_TAGE)?.event_id;
  const eingeladen = new Set(ankuendigungen.map((a) => a.event_id));
  const termin = termine.find((t) => t.id === laufende)
    ?? termine.filter((t) => (istVersammlung(t.title) || eingeladen.has(t.id)) && +new Date(t.end_date ?? t.start_date) >= heute).sort((a, b) => a.start_date.localeCompare(b.start_date))[0];
  return { termin, einladung: termin && einladungZu(termin, ankuendigungen), termine, termineDa, versammlungen };
}

const TAKT = 5000;

/**
 * Hält Abstimmungen und Verlauf frisch, während gemeinsam abgestimmt wird: Wer
 * die Seite offen hat, sieht eine geöffnete Abstimmung, ohne neu zu laden.
 */
export function useMitlaufen(laeuft: boolean) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!laeuft) return;
    const uhr = setInterval(() => {
      if (document.hidden) return;
      void qc.invalidateQueries({ queryKey: versammlungSchluessel.liste() });
      void qc.invalidateQueries({ queryKey: wahlSchluessel.alle });
    }, TAKT);
    return () => clearInterval(uhr);
  }, [laeuft, qc]);
}
