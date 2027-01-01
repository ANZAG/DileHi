import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  BookOpen, CalendarDays, Coins, FileText, Gavel, HandCoins,
  Library, MapPin, MessagesSquare, Megaphone, Package, Receipt, Vote, type LucideIcon,
} from "lucide-react";
import {
  ladeFormulare, ladeMeineAnmeldungen, ladeTeilnahmen, ladeVeranstaltungen, veranstaltungSchluessel,
} from "@/daten/veranstaltungen";
import { forumSchluessel, ladeUngeleseneThemen } from "@/daten/forum";
import { ladeMeineBeitraege, mitgliedSchluessel } from "@/daten/mitglieder";
import { ladeAbstimmungen, ladeMeineStimmen, wahlSchluessel } from "@/daten/wahlen";
import { useAuth } from "@/hooks/useAuth";
import { useMerker } from "@/hooks/useMerker";
import { useModule } from "@/hooks/useModule";
import { moduleOn, onlyActive } from "@/lib/module";
import { naechsterTermin, offeneAbstimmungen, offeneBeitraege } from "@/lib/neuigkeiten";

export type Bereich = { titel: string; icon: LucideIcon; pfad: string; module?: string; tour?: string };

/** Alle Bereiche in der Reihenfolge der Leiste. Die Anmeldungen fehlen: Sie hängen an ihrer Veranstaltung. */
export const BEREICHE: Bereich[] = [
  { titel: "Veranstaltungen", icon: CalendarDays, pfad: "/intern/veranstaltungen", module: "events" },
  { titel: "Versammlungen", icon: Megaphone, pfad: "/intern/versammlungen", module: "announcements" },
  { titel: "Forum", icon: MessagesSquare, pfad: "/intern/forum", module: "forum" },
  { titel: "Abstimmungen", icon: Vote, pfad: "/intern/abstimmungen", module: "elections" },
  { titel: "Bibliothek", icon: Library, pfad: "/intern/bibliothek", module: "library" },
  { titel: "Quellen", icon: BookOpen, pfad: "/intern/quellen", module: "sources" },
  { titel: "Mitgliederkarte", icon: MapPin, pfad: "/intern/karte", module: "member_map" },
  { titel: "Dokumente", icon: FileText, pfad: "/intern/dokumente", module: "documents" },
  { titel: "Inventar", icon: Package, pfad: "/intern/inventar", module: "inventory" },
  { titel: "Beschlüsse", icon: Gavel, pfad: "/intern/beschluesse", module: "resolutions" },
  { titel: "Kasse", icon: Coins, pfad: "/intern/beitraege?kasse", module: "contributions" },
  { titel: "Auslagen", icon: Receipt, pfad: "/intern/auslagen", module: "expense_claims" },
  { titel: "Zuwendungen", icon: HandCoins, pfad: "/intern/zuwendungen", module: "donation_receipts" },
];
/** So viele Bereiche passen ohne Rollen in die Leiste; erst darüber gibt es „Alle Bereiche“. */
const VORN = 9;

/** Meldet, ob der Bildschirm mindestens so breit ist; ohne Angabe breit genug für die Leiste. */
export function useBreit(ab = 1001) {
  const abfrage = `(min-width: ${ab}px)`;
  const [breit, setBreit] = useState(() => matchMedia(abfrage).matches);
  useEffect(() => {
    const m = matchMedia(abfrage);
    const neu = () => setBreit(m.matches);
    m.addEventListener("change", neu);
    return () => m.removeEventListener("change", neu);
  }, [abfrage]);
  return breit;
}

/** Was auf dieses Mitglied wartet, dazu die nächsten Termine. Fehlt eine Antwort der Datenbank, fehlt nur ihre Zahl. */
export function useAnstehendes() {
  const { user } = useAuth();
  const { data: module } = useModule();
  const an = (k: string) => !!user && moduleOn(module, k);
  const leise = { retry: false, staleTime: 60_000 } as const;

  const { data: termine } = useQuery({ queryKey: veranstaltungSchluessel.liste(), queryFn: ladeVeranstaltungen, enabled: an("events"), ...leise });
  const { data: teilnahmen } = useQuery({ queryKey: veranstaltungSchluessel.teilnahmen(), queryFn: ladeTeilnahmen, enabled: an("events"), ...leise });
  const { data: formulare } = useQuery({ queryKey: veranstaltungSchluessel.formulare(), queryFn: ladeFormulare, enabled: an("event_forms"), ...leise });
  const { data: anmeldungen } = useQuery({ queryKey: veranstaltungSchluessel.meineAnmeldungenVon(user?.id), queryFn: () => ladeMeineAnmeldungen(user!.id), enabled: an("event_forms"), ...leise });
  const { data: ungelesen } = useQuery({ queryKey: forumSchluessel.ungelesen(user?.id), queryFn: () => ladeUngeleseneThemen(user!.id), enabled: an("forum"), ...leise });
  const { data: abstimmungen } = useQuery({ queryKey: wahlSchluessel.abstimmungen(), queryFn: ladeAbstimmungen, enabled: an("elections"), ...leise });
  const { data: stimmen } = useQuery({ queryKey: wahlSchluessel.meineStimmen(user?.id), queryFn: () => ladeMeineStimmen(user!.id), enabled: an("elections"), ...leise });

  const termin = termine ? naechsterTermin(termine) : null;
  const antwort = termin && teilnahmen?.find((t) => t.event_id === termin.id && t.user_id === user?.id)?.status;

  // Je Termin zählt nur eins, auch wenn Antwort und Anmeldung beide fehlen.
  const heute = new Date().toISOString();
  const angemeldet = new Set(anmeldungen?.map((a) => a.form_id));
  const offeneTermine = new Set(
    anmeldungen && termine
      ? (formulare ?? []).filter((f) => f.is_open && !angemeldet.has(f.id) && termine.some((t) => t.id === f.event_id && t.start_date > heute)).map((f) => f.event_id)
      : [],
  );
  if (termin && teilnahmen && !antwort) offeneTermine.add(termin.id);

  /** Wie viel je Bereich auf dieses Mitglied wartet. */
  const wartet: Record<string, number | undefined> = {
    events: offeneTermine.size,
    forum: ungelesen?.length,
    elections: abstimmungen && stimmen ? offeneAbstimmungen(abstimmungen, stimmen).length : 0,
  };

  // Wie bei naechsterTermin: Ein Lager steht da, bis sein letzter Tag vorbei ist.
  const frueh = new Date().setHours(0, 0, 0, 0);
  const demnaechst = (termine ?? [])
    .filter((t) => +new Date(t.end_date ?? t.start_date) >= frueh)
    .sort((a, b) => a.start_date.localeCompare(b.start_date))
    .slice(0, 3)
    .map((t) => ({ ...t, offen: offeneTermine.has(t.id), antwort: teilnahmen?.find((a) => a.event_id === t.id && a.user_id === user?.id)?.status }));
  return { demnaechst, wartet, offeneTermine };
}

/** Für wie viele Jahre der eigene Beitrag noch offen ist. */
export function useOffeneBeitraege(): number {
  const { user } = useAuth();
  const { data: module } = useModule();
  const { data } = useQuery({
    queryKey: mitgliedSchluessel.meineBeitraege(user?.id),
    queryFn: () => ladeMeineBeitraege(user!.id),
    enabled: !!user && moduleOn(module, "contributions"),
    retry: false,
    staleTime: 60_000,
  });
  return data ? offeneBeitraege(data).length : 0;
}

/** Die Bereiche, die dieses Mitglied nutzen kann. */
export function useBereiche(): Bereich[] {
  const { hasPermission } = useAuth();
  const { data: module } = useModule();
  return onlyActive(BEREICHE, module)
    // Der eigene Beitrag steht im Kontomenü; die Kasse steht hier nur für jemanden, der sie ohne Zugang zur Verwaltung führt.
    .filter((b) => b.module !== "contributions" || (hasPermission("contributions.manage") && !hasPermission("admin.access")));
}

/** Ob alle Bereiche auf einmal in die Leiste passen, sodass es nichts aufzuklappen gibt. */
export const passenAlle = (bereiche: Bereich[]) => bereiche.length <= VORN;

/**
 * Die zugeklappt sichtbaren Bereiche: die wichtigsten und jeder, in dem etwas wartet.
 * Sonst bliebe etwa eine offene Anmeldung hinter „Alle Bereiche“ verborgen.
 */
export const vorn = (bereiche: Bereich[], wartet: Record<string, number | undefined>) =>
  bereiche.filter((b, i) => i < VORN || !!wartet[b.module ?? ""]);

export const tourVon = (b: Bereich) => b.tour ?? `kachel-${b.module}`;

const MERKER = "leiste-schmal";

/** Ob die Leiste eingeklappt ist; gemerkt je Gerät, damit sie auf jeder Seite so bleibt. */
export function useSchmal(): [boolean, (an: boolean) => void] {
  const [wert, setze] = useMerker(MERKER);
  return [wert === "1", (an) => setze(an ? "1" : null)];
}

let alleOffen = false;

/** Ob alle Bereiche zu sehen sind; bleibt beim Wechsel der Seite so, bis jemand umschaltet oder neu lädt. */
export function useAlle(): [boolean, (an: boolean) => void] {
  const [alle, setzen] = useState(alleOffen);
  return [alle, (an) => { alleOffen = an; setzen(an); }];
}
