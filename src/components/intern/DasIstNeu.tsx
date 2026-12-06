import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { de } from "date-fns/locale";
import { CalendarDays, Coins, MessagesSquare, Vote, type LucideIcon } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useModule, moduleOn } from "@/hooks/useModule";
import { ladeVeranstaltungen, veranstaltungSchluessel } from "@/daten/veranstaltungen";
import { forumSchluessel, ladeUngeleseneThemen } from "@/daten/forum";
import { ladeAbstimmungen, ladeMeineStimmen, wahlSchluessel } from "@/daten/wahlen";
import { ladeMeineBeitraege, mitgliedSchluessel } from "@/daten/mitglieder";
import { naechsterTermin, offeneAbstimmungen, offeneBeitraege } from "@/lib/neuigkeiten";

type Hinweis = { schluessel: string; to: string; icon: LucideIcon; text: string };

/**
 * Die Zeile „Das ist neu“ über den Kacheln: nächster Termin, ungelesene
 * Forenthemen, offene Abstimmung, offener Beitrag – jeweils nur, wenn es etwas
 * gibt und das Modul eingeschaltet ist.
 *
 * Schlägt eine Abfrage fehl, fehlt nur ihr Hinweis: Die Startseite soll an
 * einer Nebensache nicht scheitern, und die Kacheln führen ohnehin hin.
 */
export function DasIstNeu() {
  const { user } = useAuth();
  const { data: module } = useModule();
  const an = (k: string) => !!user && moduleOn(module, k);
  const leise = { retry: false, staleTime: 60_000 } as const;

  const { data: termine } = useQuery({
    queryKey: veranstaltungSchluessel.liste(),
    queryFn: ladeVeranstaltungen,
    enabled: an("events"),
    ...leise,
  });
  const { data: ungelesen } = useQuery({
    queryKey: forumSchluessel.ungelesen(user?.id),
    queryFn: () => ladeUngeleseneThemen(user!.id),
    enabled: an("forum"),
    ...leise,
  });
  const { data: abstimmungen } = useQuery({
    queryKey: wahlSchluessel.abstimmungen(),
    queryFn: ladeAbstimmungen,
    enabled: an("elections"),
    ...leise,
  });
  const { data: meineStimmen } = useQuery({
    queryKey: wahlSchluessel.meineStimmen(user?.id),
    queryFn: () => (user ? ladeMeineStimmen(user.id) : []),
    enabled: an("elections"),
    ...leise,
  });
  const { data: beitraege } = useQuery({
    queryKey: mitgliedSchluessel.meineBeitraege(user?.id),
    queryFn: () => (user?.id ? ladeMeineBeitraege(user.id) : []),
    enabled: an("contributions"),
    ...leise,
  });

  const hinweise: Hinweis[] = [];

  const termin = an("events") && termine ? naechsterTermin(termine) : null;
  if (termin) {
    const tag = format(parseISO(termin.start_date), termin.all_day ? "EEEE, d. MMMM" : "EEEE, d. MMMM, HH:mm 'Uhr'", { locale: de });
    hinweise.push({
      schluessel: "termin", icon: CalendarDays,
      to: `/intern/veranstaltungen?termin=${termin.id}`,
      text: `Nächster Termin: ${termin.title} – ${tag}`,
    });
  }

  if (an("forum") && ungelesen?.length) {
    hinweise.push({
      schluessel: "forum", icon: MessagesSquare,
      to: "/intern/forum?ansicht=ungelesen",
      text: ungelesen.length === 1 ? "1 ungelesenes Forenthema" : `${ungelesen.length} ungelesene Forenthemen`,
    });
  }

  const offen = an("elections") && abstimmungen && meineStimmen ? offeneAbstimmungen(abstimmungen, meineStimmen) : [];
  if (offen.length) {
    hinweise.push({
      schluessel: "abstimmung", icon: Vote,
      to: "/intern/abstimmungen",
      text: offen.length === 1 ? `Abstimmung läuft: ${offen[0].title}` : `${offen.length} Abstimmungen laufen`,
    });
  }

  const unbezahlt = an("contributions") && beitraege ? offeneBeitraege(beitraege) : [];
  if (unbezahlt.length) {
    hinweise.push({
      schluessel: "beitrag", icon: Coins,
      to: "/intern/beitraege",
      text: unbezahlt.length === 1
        ? `Beitrag ${unbezahlt[0].year} ist noch offen`
        : `Beiträge ${unbezahlt.map((b) => b.year).join(", ")} sind noch offen`,
    });
  }

  if (hinweise.length === 0) return null;

  return (
    <section aria-labelledby="das-ist-neu" className="mt-6">
      <h2 id="das-ist-neu" className="text-sm font-semibold text-muted-foreground mb-2">Das ist neu</h2>
      <ul className="flex flex-wrap gap-2">
        {hinweise.map((h) => (
          <li key={h.schluessel} className="min-w-0">
            <Link
              to={h.to}
              className="inline-flex max-w-full items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm hover:bg-muted transition-colors"
            >
              <h.icon size={16} className="shrink-0 text-primary" aria-hidden />
              <span className="min-w-0 break-words">{h.text}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
