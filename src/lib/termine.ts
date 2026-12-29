export interface Event {
  id: string;
  title: string;
  description: string | null;
  location: string | null;
  start_date: string;
  end_date: string | null;
  all_day: boolean;
  is_public: boolean;
  /** Erscheint nach dem Termin auf der Website unter den Auftritten. */
  als_auftritt?: boolean;
  veranstalter?: string | null;
  veranstalter_url?: string | null;
  created_by: string;
  created_at: string;
}

/** Ob und mit welchem Gastgeber ein öffentlicher Termin als Auftritt gezeigt wird. */
export interface AuftrittAngaben {
  zeigen: boolean;
  veranstalter: string;
  veranstalterUrl: string;
}

export const KEIN_AUFTRITT: AuftrittAngaben = { zeigen: false, veranstalter: "", veranstalterUrl: "" };

/**
 * Die Spalten zu den Auftritts-Angaben. Ein interner Termin ist nie ein
 * Auftritt – sonst stünde er nach dem Abwählen von „Öffentlich“ trotzdem in
 * den Daten für die Website.
 */
export function auftrittSpalten(oeffentlich: boolean, a: AuftrittAngaben) {
  const zeigen = oeffentlich && a.zeigen;
  const adresse = a.veranstalterUrl.trim();
  return {
    als_auftritt: zeigen,
    veranstalter: a.veranstalter.trim() || null,
    // Wer „burgverein.de“ einträgt, meint die Website; die Datenbank nimmt
    // nur Adressen mit http(s).
    veranstalter_url: adresse ? (/^https?:\/\//i.test(adresse) ? adresse : `https://${adresse}`) : null,
  };
}

export interface Attendee {
  id: string;
  event_id: string;
  user_id: string;
  status: string;
  profiles?: { display_name: string } | null;
}

/** Die Angaben eines Terminformulars, wie die Datums- und Uhrzeitfelder sie liefern. */
export interface Zeitangaben {
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  allDay: boolean;
}

/** Beginn und Ende für die Datenbank. Ein ganztägiger Termin reicht bis zum Ende seines letzten Tages. */
export function zeitraumSpalten({ startDate, startTime, endDate, endTime, allDay }: Zeitangaben) {
  const zeitpunkt = (tag: string, uhrzeit: string) => new Date(`${tag}T${uhrzeit}`).toISOString();
  return {
    all_day: allDay,
    start_date: zeitpunkt(startDate, allDay ? "00:00:00" : startTime),
    end_date: endDate ? zeitpunkt(endDate, allDay ? "23:59:59" : endTime) : null,
  };
}
