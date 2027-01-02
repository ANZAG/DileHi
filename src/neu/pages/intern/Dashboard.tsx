import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { isSameDay, parseISO } from "date-fns";
import { Check, ChevronRight, Settings } from "lucide-react";
import { NeuHier, TourKnopf } from "@/components/onboarding/NeuHier";
import { ladeProfil, mitgliedSchluessel } from "@/daten/mitglieder";
import { useAuth } from "@/hooks/useAuth";
import { nachMuster } from "@/lib/datumsmuster";
import BirthdayBanner from "@/neu/components/birthday-banner/BirthdayBanner";
import { AlleBereiche, Eintrag, Leiste } from "@/neu/components/Leiste";
import { passenAlle, tourVon, useAlle, useAnstehendes, useBereiche, useBreit, vorn } from "@/neu/hooks/useBereiche";

/** Wochentag und Uhrzeit; bei mehreren Tagen der erste und der letzte, etwa „Fr. bis So.“. */
function wann(t: { start_date: string; end_date: string | null; all_day: boolean | null }) {
  const tag = (d: string) => nachMuster(d, "EEEEEE.");
  if (t.end_date && !isSameDay(parseISO(t.start_date), parseISO(t.end_date))) return `${tag(t.start_date)} bis ${tag(t.end_date)}`;
  return tag(t.start_date) + (t.all_day ? "" : nachMuster(t.start_date, ", H:mm 'Uhr'"));
}

/** Seit diesem Tag ist die neue Ansicht die Vorgabe. Wer länger dabei ist, kennt noch die bisherige. */
const UMSTELLUNG = "2027-01-02T12:00:00Z";

/**
 * Startseite des Mitgliederbereichs: die Bereiche und die nächsten Termine, sonst nichts.
 *
 * Was auf das Mitglied wartet, steht als Zahl am Bereich. Eine eigene Liste
 * daneben zeigte dasselbe ein zweites Mal und füllte die Seite.
 */
export default function Dashboard() {
  const { user, hasPermission } = useAuth();
  const mitLeiste = useBreit();
  const [alle, setAlle] = useAlle();
  const { demnaechst, wartet } = useAnstehendes();
  const bereiche = useBereiche();
  const { data: profil } = useQuery({ queryKey: mitgliedSchluessel.profil(user?.id), queryFn: () => ladeProfil(user!.id), enabled: !!user });

  // Zeigt der Rundgang auf einen Bereich, der eingeklappt ist, klappen alle auf.
  useEffect(() => {
    const hoeren = (e: Event) => {
      const anker = (e as CustomEvent<{ anker?: string }>).detail?.anker;
      if (bereiche.some((b) => tourVon(b) === anker) && !vorn(bereiche, wartet).some((b) => tourVon(b) === anker)) setAlle(true);
    };
    window.addEventListener("tour-anker", hoeren);
    return () => window.removeEventListener("tour-anker", hoeren);
  });

  return (
    <section className={`start startseite ${mitLeiste ? "mit-leiste" : ""}`}>
      <div className="rahmen">
        {mitLeiste && <Leiste alle={alle} setAlle={setAlle} />}

        <div className="inhalt">
          <header>
            <h1>Hallo{profil?.first_name ? ` ${profil.first_name}` : ""}</h1>
            <TourKnopf tour="start" titel="Rundgang" />
          </header>
          {user && Date.parse(user.created_at) < Date.parse(UMSTELLUNG) ? (
            <NeuHier tour="start" anlass="neue-ansicht"
              text="Der Mitgliederbereich sieht jetzt anders aus. Ich zeige dir in zwei Minuten, was wo liegt. Zurück zur bisherigen Ansicht kommst du oben im Kontomenü." />
          ) : <NeuHier tour="start" />}
          <BirthdayBanner />

          {demnaechst.length > 0 && (
            <nav className="termine glas" aria-label="Nächste Termine">
              {demnaechst.map((t) => (
                <Link key={t.id} to={`/intern/veranstaltungen?termin=${t.id}`} className="termin">
                  <time dateTime={t.start_date}>
                    <b>{nachMuster(t.start_date, "d")}</b>{nachMuster(t.start_date, "MMM")}
                  </time>
                  <span>
                    <b>{t.title}</b>
                    <small>{wann(t)}{t.location && <span>, {t.location}</span>}</small>
                  </span>
                  {t.offen ? <em className="marke">Antwort fehlt</em> : t.antwort === "attending" ? <em className="marke da"><Check aria-hidden strokeWidth={2} />Dabei</em> : t.antwort === "declined" ? <em className="marke da">Abgesagt</em> : null}
                  <ChevronRight aria-hidden strokeWidth={1.7} />
                </Link>
              ))}
            </nav>
          )}

          {!mitLeiste && (
            <nav className="kacheln" aria-label="Bereiche">
              {(alle ? bereiche : vorn(bereiche, wartet)).map((b) => (
                <Link key={b.pfad} to={b.pfad} data-tour={tourVon(b)} className="glas">
                  <i><b.icon aria-hidden strokeWidth={1.6} /></i>
                  <b>{b.titel}</b>
                  {!!wartet[b.module ?? ""] && <u>{wartet[b.module ?? ""]}<span className="sr-only"> offen</span></u>}
                </Link>
              ))}
              <div className="weitere">
                {!passenAlle(bereiche) && <AlleBereiche alle={alle} setAlle={setAlle} />}
                {hasPermission("admin.access") && <Eintrag icon={Settings} titel="Verwaltung" ziel="/intern/verwaltung" tour="knopf-verwaltung" />}
              </div>
            </nav>
          )}
        </div>
      </div>
    </section>
  );
}
