import { Link } from "react-router-dom";
import { EINBLENDEN, EINBLENDEN_SEITE } from "@/lib/einblenden";
import { useQuery } from "@tanstack/react-query";
import { ladeMeineAuswertungsTermine, veranstaltungSchluessel } from "@/daten/veranstaltungen";
import { useAuth } from "@/hooks/useAuth";
import {
  BookOpen, Megaphone, Vote, LogOut, Settings, User, CalendarDays, MessagesSquare,
  FileText, Coins, MapPin, ClipboardList, Package, Gavel, Receipt, HandCoins,
  Compass, Library
} from "lucide-react";
import BirthdayBanner from "@/components/birthday-banner/BirthdayBanner";
import { useBranding, useWoerter } from "@/hooks/useBranding";
import { NeuHier, SeitenTitel } from "@/components/onboarding/NeuHier";
import { useModule } from "@/hooks/useModule";
import { SEITE } from "@/lib/layout";
import { DasIstNeu } from "@/components/intern/DasIstNeu";
import { onlyActive, moduleOn } from "@/lib/module";

// `module` ordnet eine Kachel ihrem Modul zu; gefiltert wird unten an einer Stelle.
const baseCards = [
  { title: "Veranstaltungen", desc: "Termine planen, zusagen und Kalender synchronisieren.", icon: CalendarDays, path: "/intern/veranstaltungen", module: "events" },
  { title: "Forum", desc: "Absprachen, Fragen und alles dazwischen.", icon: MessagesSquare, path: "/intern/forum", module: "forum" },
  { title: "Versammlungen", desc: "Ankündigungen, Einladungen und Protokolle.", icon: Megaphone, path: "/intern/versammlungen", module: "announcements" },
  { title: "Abstimmungen", desc: "Wahlen und Abstimmungen, geheim oder offen.", icon: Vote, path: "/intern/abstimmungen", module: "elections" },
  { title: "Beschlüsse", desc: "Was beschlossen wurde – nummeriert und durchsuchbar.", icon: Gavel, path: "/intern/beschluesse", module: "resolutions" },
  { title: "Auslagen", desc: "Auslagen mit Beleg einreichen und erstattet bekommen.", icon: Receipt, path: "/intern/auslagen", module: "expense_claims" },
  { title: "Zuwendungen", desc: "Zuwendungsbestätigungen fürs Finanzamt.", icon: HandCoins, path: "/intern/zuwendungen", module: "donation_receipts" },
  { title: "Dokumente", desc: "Unterlagen zum Nachlesen und Herunterladen.", icon: FileText, path: "/intern/dokumente", module: "documents" },
  { title: "Wissensbibliothek", desc: "Belege nachschlagen: Kernsatz, Fundstelle, Wortlaut und Seitenbild.", icon: Library, path: "/intern/bibliothek", module: "library" },
  { title: "Quellensammlung", desc: "Quellen nach Kategorie durchsuchen und hinzufügen.", icon: BookOpen, path: "/intern/quellen", module: "sources" },
  { title: "Mitgliederkarte", desc: "Wohnorte der Mitglieder auf einer Karte.", icon: MapPin, path: "/intern/karte", module: "member_map" },
  { title: "Inventar", desc: "Was uns gehört, wo es liegt und wer es gerade hat.", icon: Package, path: "/intern/inventar", module: "inventory" },
];

const Dashboard = () => {
  const { user, signOut, roles, roleLabels, hasPermission } = useAuth();
  const canAdmin = hasPermission("admin.access");
  const branding = useBranding();
  const woerter = useWoerter();
  const einrichtungOffen = !branding.setup_done_at;

  // Auswertungen zeigen, wenn Vorstand oder Organisator eines aktuellen oder kommenden Termins.
  const { data: organizedEvents = [] } = useQuery({
    queryKey: veranstaltungSchluessel.meineAuswertungen(user?.id, hasPermission("events.moderate")),
    queryFn: () => ladeMeineAuswertungsTermine(user!.id, hasPermission("events.moderate")),
    enabled: !!user,
  });

  const { data: module } = useModule();

  const showEvalCard = organizedEvents.length > 0 && moduleOn(module, "event_forms");
  const cards = onlyActive(
    showEvalCard
      ? [
          ...baseCards.slice(0, 1),
          {
            title: "Anmeldungen",
            desc: "Wer kommt, und was dafür gebraucht wird.",
            icon: ClipboardList,
            path: "/intern/auswertungen",
            module: "event_forms",
          },
          ...baseCards.slice(1),
        ]
      : baseCards,
    module
  );

  return (
    <div className={SEITE}>
      <div className={EINBLENDEN_SEITE}>
        {/* Hinweis auf die Einrichtung, bis der Durchlauf beendet ist – nur für die, die sie abarbeiten können. */}
        {einrichtungOffen && canAdmin ? (
          <Link
            to="/intern/verwaltung?reiter=einrichtung"
            className="mb-6 flex flex-wrap items-center gap-2 rounded-lg border border-primary/40 bg-primary/5 p-3 text-sm hover:bg-primary/10"
          >
            <Compass size={18} className="text-primary" />
            <span className="font-medium">Die Einrichtung ist noch nicht abgeschlossen.</span>
            <span className="text-muted-foreground">
              Schritt für Schritt durch alles, was {woerter.organisationGenitiv} Installation braucht.
            </span>
            <span className="ml-auto text-primary">Weiter →</span>
          </Link>
        ) : null}
        <div className="flex flex-col gap-4 mb-8">
          <div>
            <SeitenTitel tour="start" titel="Rundgang">Mitgliederbereich</SeitenTitel>
            <div className="text-sm text-muted-foreground mt-1 flex flex-wrap items-center gap-x-1 gap-y-1.5">
              <span className="break-all sm:break-normal">Angemeldet als {user?.email}</span>
              {roles.map((r) => (
                <span key={r} className="text-xs bg-primary/10 text-primary px-2 py-0.5 rounded">
                  {roleLabels[r] ?? r}
                </span>
              ))}
            </div>
          </div>
          <div className="flex gap-2 flex-wrap">
            <Link
              to="/intern/profil"
              data-tour="knopf-profil"
              className="inline-flex items-center gap-2 px-3 py-2 text-sm rounded-md border hover:bg-muted transition-colors"
            >
              <User size={16} /> Profil
            </Link>
            {canAdmin && (
              <Link
                to="/intern/verwaltung"
                data-tour="knopf-verwaltung"
                className="inline-flex items-center gap-2 px-3 py-2 text-sm rounded-md border hover:bg-muted transition-colors"
              >
                <Settings size={16} /> Verwaltung
              </Link>
            )}
            {moduleOn(module, "contributions") && (
            <Link
              to="/intern/beitraege"
              data-tour="knopf-beitraege"
              className="inline-flex items-center gap-2 px-3 py-2 text-sm rounded-md border hover:bg-muted transition-colors"
            >
              <Coins size={16} /> Beiträge
            </Link>
            )}
            <button
              onClick={signOut}
              className="inline-flex items-center gap-2 px-3 py-2 text-sm rounded-md border hover:bg-muted transition-colors"
            >
              <LogOut size={16} /> Abmelden
            </button>
          </div>
        </div>

        <NeuHier tour="start" />

        <BirthdayBanner />

        <DasIstNeu />

        <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6 mt-6">
          {cards.map((card, i) => (
            // Der Versatz läuft nur über die ersten beiden Reihen. Bei zwölf
            // Modulen erschien die letzte Kachel sonst erst nach 1,7 s – auf
            // der Seite, die man am häufigsten öffnet.
            <div
              key={card.path + card.title}
              className={EINBLENDEN}
              style={{ animationDelay: `${Math.min(i, 5) * 60}ms` }}
            >
              <Link
                to={card.path}
                data-tour={card.module ? `kachel-${card.module}` : undefined}
                className="flex flex-col p-3 sm:p-6 rounded-lg border bg-card hover:shadow-md transition-shadow h-full overflow-hidden"
              >
                <span className="mb-1 flex items-center gap-2">
                  <card.icon size={22} className="text-primary shrink-0" aria-hidden />
                  <h2 className="min-w-0 font-serif text-sm sm:text-lg font-semibold break-words hyphens-auto" lang="de">{card.title}</h2>
                </span>
                <p className="text-xs sm:text-sm text-muted-foreground break-words">{card.desc}</p>
              </Link>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
