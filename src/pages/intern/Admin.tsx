import { Suspense, useEffect, useState } from "react";
import { RECHTE_VORSCHAU } from "@/lib/websiteUmstieg";
import { EINBLENDEN_SEITE } from "@/lib/einblenden";
import { useAuth } from "@/hooks/useAuth";
import { useBranding, useWoerter } from "@/hooks/useBranding";
import { useDateiablageVerbindung } from "@/daten/einstellungen";
// Jede Kachel ein eigenes Symbol: Beim Suchen zaehlt die Form, bevor man den Text liest.
import {
  ArrowLeft, Users, UserCog, Image, Palette, BookOpen, Tags, Mail, MailPlus,
  Eye, Shield, FileText, FileSignature, History, ClipboardList, ListChecks,
  Menu as MenuIcon, ScrollText, Code2, MessagesSquare, PackageOpen, Compass,
  UserCog2, Inbox, Coins, ShieldCheck, CalendarClock, ShieldQuestion, ClipboardCheck,
  FolderOpen, Library, Sparkles } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { useRechteschranke } from "@/hooks/useRechteschranke";
import { useModule } from "@/hooks/useModule";
import { SEITE } from "@/lib/layout";
import { lazyPage } from "@/lib/nachladen";
import { NeuHier, SeitenTitel } from "@/components/onboarding/NeuHier";
import { onlyActive } from "@/lib/module";
import { Bereichswahl } from "@/components/ui/bereichswahl";

// Jeder Baustein wird erst beim ersten Öffnen seines Reiters geladen; zusammen
// wären sie weit über ein Megabyte.
const GalleryAdmin = lazyPage(() => import("@/components/admin/GalleryAdmin"));
const EpochenListeAdmin = lazyPage(() => import("@/components/admin/EpochenListeAdmin"));
// Übersetzungen der kurzen öffentlichen Texte, gefiltert auf das, was der Reiter pflegt.
const RahmentexteAdmin = lazyPage(() => import("@/components/admin/RahmentexteAdmin"));
const MemberRegistry = lazyPage(() => import("@/components/admin/MemberRegistry"));
const ContactMessages = lazyPage(() => import("@/components/admin/ContactMessages"));
const RolesPermissionsPanel = lazyPage(() => import("@/components/admin/RolesPermissionsPanel"));
const AuditLogPanel = lazyPage(() => import("@/components/admin/AuditLogPanel"));
const MemberApplicationsAdmin = lazyPage(() => import("@/components/admin/MemberApplicationsAdmin"));
const FormTemplateAdmin = lazyPage(() => import("@/components/admin/FormTemplateAdmin"));
const PersonaPublishAdmin = lazyPage(() => import("@/components/admin/PersonaPublishAdmin"));
const EmbedAdmin = lazyPage(() => import("@/components/admin/EmbedAdmin"));
const FileStorageAdmin = lazyPage(() => import("@/components/admin/FileStorageAdmin"));
const NachweiseAdmin = lazyPage(() => import("@/components/admin/NachweiseAdmin"));
const BibliothekPflege = lazyPage(() => import("@/pages/intern/bibliothek/Pflege"));
const FristenAdmin = lazyPage(() => import("@/components/admin/FristenAdmin"));
const EinwilligungenAdmin = lazyPage(() => import("@/components/admin/EinwilligungenAdmin"));
const ForumCategoriesAdmin = lazyPage(() => import("@/components/admin/ForumCategoriesAdmin"));
const DokumentkategorienAdmin = lazyPage(() => import("@/components/admin/DokumentkategorienAdmin"));
const SitePagesAdmin = lazyPage(() => import("@/components/admin/SitePagesAdmin"));
const NeueWebsiteAdmin = lazyPage(() => import("@/components/admin/NeueWebsiteAdmin"));
const ErscheinungsbildAdmin = lazyPage(() => import("@/components/admin/ErscheinungsbildAdmin"));
const VorlagenAdmin = lazyPage(() => import("@/components/admin/VorlagenAdmin"));
const AufnahmeantragAdmin = lazyPage(() => import("@/components/admin/AufnahmeantragAdmin"));
const ProfilfelderAdmin = lazyPage(() => import("@/components/admin/ProfilfelderAdmin"));
const ModuleAdmin = lazyPage(() => import("@/components/admin/ModuleAdmin"));
const Einrichtungsassistent = lazyPage(() => import("@/components/admin/Einrichtungsassistent"));
const MenueAdmin = lazyPage(() => import("@/components/admin/MenueAdmin"));
const KategorienAdmin = lazyPage(() => import("@/components/admin/KategorienAdmin"));
const OnboardingAdmin = lazyPage(() => import("@/components/admin/OnboardingAdmin"));
const RollenAdmin = lazyPage(() => import("@/components/admin/RollenAdmin"));

/** Platzhalter, bis der Baustein eines Reiters geladen ist, damit der Rahmen nicht leer zuckt. */
const ReiterLaedt = () => (
  <div className="space-y-3" role="status">
    <div className="h-6 w-1/3 rounded bg-muted animate-pulse" />
    <div className="h-4 w-5/6 rounded bg-muted animate-pulse" />
    <div className="h-4 w-2/3 rounded bg-muted animate-pulse" />
    <div className="h-4 w-3/4 rounded bg-muted animate-pulse" />
    <span className="sr-only">Wird geladen …</span>
  </div>
);

type AdminTab = "members" | "applications" | "gallery" | "sources" | "visitor" | "messages" | "permissions" | "audit" | "formtemplate" | "personas" | "embed" | "forum" | "sitepages" | "neuewebsite" | "menue" | "kategorien" | "erscheinungsbild" | "vorlagen" | "aufnahmeantrag" | "profilfelder" | "module" | "erstesschritte" | "rollen" | "ablage" | "beitraege" | "nachweise" | "fristen" | "einwilligungen" | "einrichtung" | "dokumentablagen" | "bibliothek";


const Admin = () => {
  const { hasPermission } = useAuth();
  const canAdmin = hasPermission("admin.access");
  const canMembers = hasPermission("members.manage");
  const canRoles = hasPermission("roles.manage");
  const canAudit = hasPermission("audit.view");
  // Vereinssachen wie Aufnahmeantrag oder E-Mail-Texte: Vorstand mit
  // club.settings, aber auch, wer die Technik betreut.
  const canOrganisation = hasPermission("club.settings") || hasPermission("system.settings");
  // Hooks vor dem vorzeitigen return weiter unten, sonst liefen sie nicht bei jedem Aufbau.
  const { data: module } = useModule();
  const woerter = useWoerter();
  // Solange der gefuehrte Durchlauf nicht beendet ist, bleibt die Kachel stehen.
  const einrichtungOffen = !useBranding().setup_done_at;
  // Den Eingangskorb gibt es nur, wenn die Dateien in SharePoint liegen.
  const { data: dateiablage } = useDateiablageVerbindung({ enabled: canAdmin });

  // ?reiter=… öffnet einen bestimmten Reiter, etwa beim Zurück aus dem
  // Seiteneditor. Was der Reiter zeigt, schützen weiter unten die Rechte.
  const [params] = useSearchParams();
  // Die Rechte stehen erst nach dem ersten Aufbau fest. Als Anfangswert von
  // `useState` bliebe `canMembers` für immer falsch und die Verwaltung öffnete
  // sich stets bei der Galerie statt bei den Mitgliedern. Gewählt wird erst,
  // wenn jemand eine Kachel anklickt.
  const [gewaehlterTab, setActiveTab] = useState<AdminTab | null>(
    () => params.get("reiter") as AdminTab | null
  );
  const gewuenschterTab: AdminTab = gewaehlterTab ?? (canMembers ? "members" : "gallery");
  // Welcher Reiter offen ist. null heisst „der, in dem das Geöffnete liegt“.
  const [offeneGruppeTitel, setOffeneGruppeTitel] = useState<string | null>(null);

  // Die Führung meldet ihr Ziel mit „tour-anker“. Liegt es hinter einem Reiter,
  // wird dieser geöffnet, sonst fände die Hervorhebung das Element nicht.
  useEffect(() => {
    const hoeren = (e: Event) => {
      const anker = (e as CustomEvent<{ anker?: string }>).detail?.anker;
      if (!anker?.startsWith("kachel-")) return;
      setActiveTab(anker.slice("kachel-".length) as AdminTab);
      setOffeneGruppeTitel(null);
    };
    window.addEventListener("tour-anker", hoeren);
    return () => window.removeEventListener("tour-anker", hoeren);
  }, []);

  const schranke = useRechteschranke(canAdmin);
  if (schranke) return schranke;

  // Die Gruppen entsprechen der Frage, mit der jemand herkommt: eine Person,
  // die öffentliche Seite, der Mitgliederbereich, die Technik.
  const alleTabs = [
    ...(canMembers ? [
      { id: "members" as const, gruppe: "personen", label: "Mitglieder", icon: Users, desc: "Einladen, Rolle vergeben, Austritt eintragen" },
      { id: "applications" as const, gruppe: "personen", label: "Anträge", icon: ClipboardList, desc: "Mitgliedsanträge prüfen" , module: "applications"},
    ] : []),
    { id: "messages" as const, gruppe: "personen", label: "Kontaktanfragen", icon: Mail, desc: "Anfragen von der Website beantworten" , module: "contact"},
    ...(hasPermission("site.content_edit") || hasPermission("site.layout_edit") ? [
      { id: "sitepages" as const, gruppe: "website", label: "Seiten", icon: FileText, desc: "Öffentliche Seiten zusammenstellen" },
    ] : []),
    ...(RECHTE_VORSCHAU.some(hasPermission) ? [
      { id: "neuewebsite" as const, gruppe: "website", label: "Neue Website", icon: Sparkles, desc: "Ansehen, bevor sie online geht" },
    ] : []),
    ...(hasPermission("site.layout_edit") ? [
      { id: "menue" as const, gruppe: "website", label: "Menü", icon: MenuIcon, desc: "Punkte in der Kopfzeile" },
    ] : []),
    ...(hasPermission("gallery.manage") ? [
      { id: "gallery" as const, gruppe: "website", label: "Galerie", icon: Image, desc: "Bilder für die Galerie auf der Website" , module: "gallery"},
    ] : []),
    ...(hasPermission("epoch_sources.manage") ? [
      { id: "sources" as const, gruppe: "website", label: "Quellen", icon: BookOpen, desc: "Literaturangaben je Thema" , module: "sources"},
    ] : []),
    ...(hasPermission("visitor_highlights.manage") ? [
      { id: "visitor" as const, gruppe: "website", label: "Besucher-Highlights", icon: Eye, desc: "Stichpunkte „Was Besucher erwartet“" , module: "visitor_highlights"},
    ] : []),
    ...(hasPermission("personas.publish") ? [
      { id: "personas" as const, gruppe: "website", label: "Darstellungen", icon: ScrollText, desc: "Darstellungen ohne Namen freigeben" , module: "personas"},
    ] : []),
    ...(hasPermission("site.content_edit") || hasPermission("gallery.manage") ? [
      { id: "kategorien" as const, gruppe: "website", label: "Kategorien", icon: Tags, desc: "Themen für Galerie, Quellen und Highlights" },
    ] : []),
    ...(hasPermission("system.integrations") && dateiablage?.file_storage === "sharepoint" ? [
      { id: "ablage" as const, gruppe: "intern", label: "Eingangskorb", icon: Inbox, desc: "Dateien aus SharePoint zuordnen", module: "sources" },
    ] : []),
    ...(hasPermission("consents.manage") ? [
      { id: "einwilligungen" as const, gruppe: "verein", label: "Einwilligungen", icon: ShieldQuestion, desc: "Fotofreigaben und Notfallkontakte", module: "consents" },
    ] : []),
    ...(hasPermission("deadlines.manage") ? [
      { id: "fristen" as const, gruppe: "verein", label: "Fristen", icon: CalendarClock, desc: "Finanzamt, Register, Versammlung, Versicherung", module: "club_deadlines" },
    ] : []),
    ...(hasPermission("library.manage") ? [
      { id: "bibliothek" as const, gruppe: "intern", label: "Wissensbibliothek", icon: Library, desc: "Aus SharePoint einlesen, Stand prüfen", module: "library" },
    ] : []),
    ...(hasPermission("certificates.manage") || hasPermission("certificates.view") ? [
      { id: "nachweise" as const, gruppe: "intern", label: "Nachweise", icon: ShieldCheck, desc: "Qualifikationen mit Ablaufdatum", module: "certificates" },
    ] : []),
    // Nach beendetem Durchlauf faellt die Kachel weg; `?reiter=einrichtung`
    // oeffnet die Einrichtung weiterhin, weil der Inhalt am Reiter haengt.
    ...(hasPermission("system.settings") && einrichtungOffen ? [
      { id: "einrichtung" as const, gruppe: "technik", label: "Einrichtung", icon: ClipboardCheck, desc: "Was steht, was noch fehlt" },
    ] : []),
    ...(hasPermission("system.settings") ? [
      { id: "erscheinungsbild" as const, gruppe: "technik", label: "Erscheinungsbild", icon: Palette, desc: "Name, Logo, Farben, E-Mail, Dateiablage" },
    ] : []),
    ...(hasPermission("system.integrations") ? [
      { id: "embed" as const, gruppe: "technik", label: "Einbindung", icon: Code2, desc: "Inhalte auf fremden Seiten zeigen" , module: "embedding"},
    ] : []),
    ...(canOrganisation ? [
      { id: "vorlagen" as const, gruppe: "system", label: "E-Mail-Vorlagen", icon: MailPlus, desc: "Texte der versendeten Mails" },
      { id: "aufnahmeantrag" as const, gruppe: "system", label: "Aufnahmeantrag", icon: FileSignature, desc: `Felder, Texte und Verweis auf ${woerter.satzung}` , module: "applications"},
      { id: "profilfelder" as const, gruppe: "intern", label: "Mitgliederprofil", icon: UserCog, desc: "Welche Angaben Mitglieder pflegen" },
      { id: "beitraege" as const, gruppe: "intern", label: "Beiträge", icon: Coins, desc: "Beitragsmodell, Bankverbindung, Stufen", module: "contributions" },
      { id: "erstesschritte" as const, gruppe: "system", label: "Erste Schritte", icon: Compass, desc: "Die Einführung für neue Mitglieder" },
    ] : []),
    ...(hasPermission("forum.categories_manage") ? [
      { id: "forum" as const, gruppe: "intern", label: "Forum-Rubriken", icon: MessagesSquare, desc: "Rubriken und wer darin schreiben darf" , module: "forum"},
    ] : []),
    ...(hasPermission("documents.manage") ? [
      { id: "dokumentablagen" as const, gruppe: "intern", label: "Dokumentablagen", icon: FolderOpen, desc: "Wonach Dokumente sortiert sind und wer hineinsieht", module: "documents" },
    ] : []),
    ...(hasPermission("events.moderate") ? [
      { id: "formtemplate" as const, gruppe: "system", label: "Umfrage-Vorlage", icon: ListChecks, desc: "Standardfragen für neue Anmeldungen" , module: "event_forms"},
    ] : []),
    ...(hasPermission("system.modules") ? [
      { id: "module" as const, gruppe: "technik", label: "Module", icon: PackageOpen, desc: "Welche Bereiche ihr nutzt" },
    ] : []),
    ...(canRoles ? [
      { id: "rollen" as const, gruppe: "system", label: "Rollen", icon: UserCog2, desc: "Welche Rollen es bei euch gibt" },
      { id: "permissions" as const, gruppe: "system", label: "Berechtigungen", icon: Shield, desc: "Was eine Rolle darf" },
    ] : []),
    ...(canAudit ? [
      { id: "audit" as const, gruppe: "intern", label: "Löschprotokoll", icon: History, desc: "Gelöschte Abstimmungen mit ihrem Ergebnis" },
    ] : []),
  ];

  // Bausteine, die ihre Abschnitte selbst als Karten zeichnen und keinen Rahmen brauchen.
  const EIGENE_KARTEN = new Set<AdminTab>(["erscheinungsbild", "beitraege"]);

  const sichtbareTabs = onlyActive(alleTabs, module);

  // Ein abgeschaltetes Modul hat keine Kachel mehr. Ohne diesen Rückfall
  // zeigte ?reiter=fristen trotzdem dessen Inhalt – unter den Kacheln einer
  // ganz anderen Gruppe, weil zum Reiter keine passte.
  const activeTab: AdminTab = sichtbareTabs.some((t) => t.id === gewuenschterTab)
    ? gewuenschterTab
    : sichtbareTabs[0]?.id ?? gewuenschterTab;

  const gruppen: { titel: string; tabs: typeof alleTabs }[] = [];
  for (const [schluessel, titel] of [
    ["personen", "Mitglieder und Anfragen"],
    ["website", "Öffentliche Website"],
    ["intern", "Mitgliederbereich"],
    // Nur für gemeinnützige Vereine; ohne Kacheln erscheint die Gruppe nicht.
    ["verein", woerter.leitungsgruppe],
    ["system", "Allgemeine Einstellungen"],
    // Nur mit der Zusatzrolle Websiteadmin; sonst erscheint die Gruppe nicht.
    ["technik", "Technik"],
  ] as const) {
    const tabs = sichtbareTabs.filter((t) => t.gruppe === schluessel);
    if (tabs.length > 0) gruppen.push({ titel, tabs });
  }

  const offeneGruppe =
    gruppen.find((g) => g.titel === offeneGruppeTitel) ??
    gruppen.find((g) => g.tabs.some((t) => t.id === activeTab)) ??
    gruppen[0];

  // Ein neuer Reiter zeigt gleich seine erste Kachel statt des alten Inhalts.
  const oeffneGruppe = (gruppe: (typeof gruppen)[number]) => {
    setOffeneGruppeTitel(gruppe.titel);
    if (!gruppe.tabs.some((t) => t.id === activeTab) && gruppe.tabs[0]) {
      setActiveTab(gruppe.tabs[0].id);
    }
  };

  return (
    <div className={SEITE}>
      <div className={EINBLENDEN_SEITE}>
        <div className="flex items-center gap-4 mb-6">
          <Link to="/intern" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft size={16} /> Zurück
          </Link>
          <SeitenTitel tour="verwaltung">Verwaltung</SeitenTitel>
        </div>

        <NeuHier
          tour="verwaltung"
          text="Zum ersten Mal in der Verwaltung? Kurz gezeigt, was hier wo liegt."
        />

        {/* Gruppen als Reiter, damit nicht alle Kacheln den Inhalt nach unten schieben. */}
        <Bereichswahl
          bereiche={gruppen.map((g) => ({ id: g.titel, label: g.titel }))}
          aktiv={offeneGruppe?.titel}
          onWechsel={(titel) => oeffneGruppe(gruppen.find((g) => g.titel === titel)!)}
        />

        <div className="mb-8">
          {offeneGruppe && (
            <section>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {offeneGruppe.tabs.map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    aria-current={activeTab === tab.id ? "page" : undefined}
                    // Ziel der Fuehrung; den Reiter dazu oeffnet der Effekt oben.
                    data-tour={`kachel-${tab.id}`}
                    className={`flex flex-col p-3 sm:p-4 rounded-lg border text-left transition-all ${
                      activeTab === tab.id
                        ? "bg-primary/5 border-primary shadow-sm"
                        : "bg-card hover:shadow-sm"
                    }`}
                  >
                    {/* Die gewählte Kachel ist am Rahmen und am Grund zu
                        erkennen; die Beschriftung bleibt dunkel. */}
                    <span className="flex items-center gap-2">
                      <tab.icon size={18} aria-hidden className={`shrink-0 ${activeTab === tab.id ? "text-primary" : "text-muted-foreground"}`} />
                      <span className="text-sm font-semibold">{tab.label}</span>
                    </span>
                    <span className="text-xs text-muted-foreground mt-0.5 hidden sm:block">{tab.desc}</span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>

        <div className={EIGENE_KARTEN.has(activeTab) ? "" : "p-5 rounded-lg border bg-card"}>
          {/* Grenze im Rahmen: Reiter und Kacheln bleiben stehen, während der Baustein lädt. */}
          <Suspense fallback={<ReiterLaedt />}>
          {activeTab === "members" && canMembers && <MemberRegistry />}
          {activeTab === "applications" && canMembers && <MemberApplicationsAdmin />}
          {activeTab === "messages" && <ContactMessages />}
          {activeTab === "sitepages" && (hasPermission("site.content_edit") || hasPermission("site.layout_edit")) && <SitePagesAdmin />}
          {activeTab === "neuewebsite" && RECHTE_VORSCHAU.some(hasPermission) && <NeueWebsiteAdmin />}
          {activeTab === "menue" && hasPermission("site.layout_edit") && <MenueAdmin />}
          {activeTab === "kategorien" && (hasPermission("site.content_edit") || hasPermission("gallery.manage")) && <KategorienAdmin />}
          {activeTab === "einrichtung" && hasPermission("system.settings") && (
            <Einrichtungsassistent oeffne={(ziel) => setActiveTab(ziel as AdminTab)} />
          )}
          {activeTab === "erscheinungsbild" && hasPermission("system.settings") && <ErscheinungsbildAdmin />}
          {activeTab === "vorlagen" && canOrganisation && <VorlagenAdmin />}
          {activeTab === "aufnahmeantrag" && canOrganisation && <AufnahmeantragAdmin />}
          {activeTab === "profilfelder" && canOrganisation && <ProfilfelderAdmin />}
          {activeTab === "beitraege" && canOrganisation && <ErscheinungsbildAdmin teil="beitraege" />}
          {activeTab === "bibliothek" && hasPermission("library.manage") && <BibliothekPflege eingebettet />}
          {activeTab === "nachweise" && (hasPermission("certificates.manage") || hasPermission("certificates.view")) && <NachweiseAdmin />}
          {activeTab === "fristen" && hasPermission("deadlines.manage") && <FristenAdmin />}
          {activeTab === "einwilligungen" && hasPermission("consents.manage") && <EinwilligungenAdmin />}
          {activeTab === "module" && hasPermission("system.modules") && <ModuleAdmin />}
          {activeTab === "erstesschritte" && canOrganisation && <OnboardingAdmin />}
          {activeTab === "gallery" && hasPermission("gallery.manage") && (
            <><GalleryAdmin /><RahmentexteAdmin arten={["gallery"]} titel="Bildbeschreibungen in anderen Sprachen" /></>
          )}
          {activeTab === "sources" && hasPermission("epoch_sources.manage") && (
            <><EpochenListeAdmin art="quellen" /><RahmentexteAdmin arten={["source"]} titel="Quellen in anderen Sprachen" /></>
          )}
          {activeTab === "visitor" && hasPermission("visitor_highlights.manage") && (
            <><EpochenListeAdmin art="besucherpunkte" /><RahmentexteAdmin arten={["visitor"]} titel="Diese Aufzählung in anderen Sprachen" /></>
          )}
          {activeTab === "personas" && hasPermission("personas.publish") && <PersonaPublishAdmin />}
          {activeTab === "embed" && hasPermission("system.integrations") && <EmbedAdmin />}
          {activeTab === "ablage" && hasPermission("system.integrations") && <FileStorageAdmin />}
          {activeTab === "forum" && hasPermission("forum.categories_manage") && <ForumCategoriesAdmin />}
          {activeTab === "dokumentablagen" && hasPermission("documents.manage") && <DokumentkategorienAdmin />}
          {activeTab === "rollen" && canRoles && <RollenAdmin />}
          {activeTab === "permissions" && canRoles && <RolesPermissionsPanel />}
          {activeTab === "audit" && canAudit && <AuditLogPanel />}
          {activeTab === "formtemplate" && hasPermission("events.moderate") && <FormTemplateAdmin />}
          </Suspense>
        </div>
      </div>
    </div>
  );
};

export default Admin;
