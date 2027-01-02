import { Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ChevronLeft, ChevronRight, CodeXml, Globe, Landmark, Minus, Plus, Search, SlidersHorizontal, UsersRound, DoorOpen, type LucideIcon,
  Users, UserCog, Image, Palette, BookOpen, Tags, Mail, MailPlus,
  Eye, Shield, FileText, FileSignature, History, ClipboardList, ListChecks,
  Menu as MenuIcon, ScrollText, Code2, MessagesSquare, PackageOpen, Compass,
  UserCog2, Inbox, Coins, ShieldCheck, CalendarClock, ShieldQuestion, ClipboardCheck,
  FolderOpen, HandCoins, Library, Settings, Languages, Sparkles } from "lucide-react";
import { NeuHier, TourKnopf } from "@/components/onboarding/NeuHier";
import { aufnahmeSchluessel, ladeAntraege } from "@/daten/aufnahme";
import { useDateiablageVerbindung } from "@/daten/einstellungen";
import { fristSchluessel, ladeFristen } from "@/daten/fristen";
import { ladeKontaktantworten, ladeKontaktnachrichten, wartendeAnfragen, websiteSchluessel } from "@/daten/website";
import { useAuth } from "@/hooks/useAuth";
import { useBranding, useWoerter } from "@/hooks/useBranding";
import { useModule } from "@/hooks/useModule";
import { useRechteschranke } from "@/hooks/useRechteschranke";
import { RECHTE_VORSCHAU } from "@/lib/websiteUmstieg";
import { tageBis } from "@/lib/datum";
import { onlyActive } from "@/lib/module";
import { lazyPage } from "@/lib/nachladen";
import { Leiste, Leistenrahmen } from "@/neu/components/Leiste";
import { useAlle, useBreit, useSchmal } from "@/neu/hooks/useBereiche";

// Jeder Baustein wird erst beim ersten Öffnen geladen; zusammen wären sie weit
// über ein Megabyte.
const GalleryAdmin = lazyPage(() => import("@/neu/components/admin/GalleryAdmin"));
const EpochenListeAdmin = lazyPage(() => import("@/components/admin/EpochenListeAdmin"));
const Uebersetzungen = lazyPage(() => import("@/neu/components/admin/Uebersetzungen"));
const MemberRegistry = lazyPage(() => import("@/neu/components/admin/MemberRegistry"));
const ContactMessages = lazyPage(() => import("@/neu/components/admin/ContactMessages"));
const RolesPermissionsPanel = lazyPage(() => import("@/neu/components/admin/RolesPermissionsPanel"));
const AuditLogPanel = lazyPage(() => import("@/components/admin/AuditLogPanel"));
const Kasse = lazyPage(() => import("@/neu/components/kasse/Kasse"));
const MemberApplicationsAdmin = lazyPage(() => import("@/neu/components/admin/MemberApplicationsAdmin"));
const FormTemplateAdmin = lazyPage(() => import("@/neu/components/admin/FormTemplateAdmin"));
const PersonaPublishAdmin = lazyPage(() => import("@/neu/components/admin/PersonaPublishAdmin"));
const EmbedAdmin = lazyPage(() => import("@/components/admin/EmbedAdmin"));
const FileStorageAdmin = lazyPage(() => import("@/neu/components/admin/FileStorageAdmin"));
const NachweiseAdmin = lazyPage(() => import("@/components/admin/NachweiseAdmin"));
const BibliothekPflege = lazyPage(() => import("@/neu/pages/intern/bibliothek/Pflege"));
const FristenAdmin = lazyPage(() => import("@/components/admin/FristenAdmin"));
const EinwilligungenAdmin = lazyPage(() => import("@/components/admin/EinwilligungenAdmin"));
const ForumCategoriesAdmin = lazyPage(() => import("@/components/admin/ForumCategoriesAdmin"));
const DokumentkategorienAdmin = lazyPage(() => import("@/components/admin/DokumentkategorienAdmin"));
const SitePagesAdmin = lazyPage(() => import("@/components/admin/SitePagesAdmin"));
const NeueWebsiteAdmin = lazyPage(() => import("@/components/admin/NeueWebsiteAdmin"));
const ErscheinungsbildAdmin = lazyPage(() => import("@/neu/components/admin/ErscheinungsbildAdmin"));
const VorlagenAdmin = lazyPage(() => import("@/neu/components/admin/VorlagenAdmin"));
const AufnahmeantragAdmin = lazyPage(() => import("@/neu/components/admin/AufnahmeantragAdmin"));
const ProfilfelderAdmin = lazyPage(() => import("@/neu/components/admin/ProfilfelderAdmin"));
const ModuleAdmin = lazyPage(() => import("@/components/admin/ModuleAdmin"));
const Einrichtungsassistent = lazyPage(() => import("@/components/admin/Einrichtungsassistent"));
const MenueAdmin = lazyPage(() => import("@/neu/components/admin/MenueAdmin"));
const KategorienAdmin = lazyPage(() => import("@/components/admin/KategorienAdmin"));
const OnboardingAdmin = lazyPage(() => import("@/neu/components/admin/OnboardingAdmin"));
const RollenAdmin = lazyPage(() => import("@/neu/components/admin/RollenAdmin"));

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

type AdminTab = "members" | "applications" | "gallery" | "sources" | "visitor" | "messages" | "permissions" | "audit" | "formtemplate" | "personas" | "embed" | "forum" | "sitepages" | "neuewebsite" | "uebersetzungen" | "menue" | "kategorien" | "erscheinungsbild" | "vorlagen" | "aufnahmeantrag" | "profilfelder" | "module" | "erstesschritte" | "rollen" | "ablage" | "beitraege" | "kasse" | "nachweise" | "fristen" | "einwilligungen" | "einrichtung" | "dokumentablagen" | "bibliothek";

type Gruppenschluessel = "personen" | "website" | "intern" | "verein" | "system" | "technik";
type Gruppe = { schluessel: Gruppenschluessel; titel: string; icon: LucideIcon; tabs: { id: AdminTab; label: string; desc: string }[] };

const GRUPPENBILD: Record<Gruppenschluessel, LucideIcon> = {
  personen: UsersRound, website: Globe, intern: DoorOpen, verein: Landmark, system: SlidersHorizontal, technik: CodeXml,
};

/** Bausteine, die ihre Abschnitte selbst als Karten zeichnen und keinen Rahmen brauchen. */
const EIGENE_KARTEN = new Set<AdminTab>(["erscheinungsbild", "beitraege"]);

/** Wörter, nach denen jemand sucht, die aber weder im Namen noch in der Beschreibung stehen. */
const SUCHWORTE: Partial<Record<AdminTab, string>> = {
  members: "person einladung austritt eintritt liste adresse telefon passwort", applications: "aufnahme beitritt neu", messages: "nachricht post museum veranstalter",
  sitepages: "text startseite homepage inhalt", neuewebsite: "umstellen umschalten design vorschau online", uebersetzungen: "sprache englisch französisch translation", menue: "navigation", gallery: "foto bild", personas: "rolle darstellung", fristen: "termin steuer", einwilligungen: "foto datenschutz",
  erscheinungsbild: "wappen schrift gold", vorlagen: "mail text brief", beitraege: "geld konto iban beiträge", kasse: "geld zahlung überweisung beitrag offen", permissions: "rechte darf zugriff", rollen: "amt officiatus", formtemplate: "anmeldung fragen",
  module: "abschalten einschalten bereich", audit: "gelöscht", ablage: "dateien sharepoint", dokumentablagen: "ordner dateien", nachweise: "schein ausbildung", profilfelder: "felder angaben",
};

/** Wie viel in den Bereichen wartet: offene Anträge, wartende Anfragen, Fristen in der Erinnerungszeit. */
function useWartendes(sichtbar: (id: AdminTab) => boolean): Partial<Record<AdminTab, number>> {
  const leise = { retry: false, staleTime: 60_000 } as const;
  const { data: antraege } = useQuery({ queryKey: aufnahmeSchluessel.antraege(), queryFn: ladeAntraege, enabled: sichtbar("applications"), ...leise });
  const { data: nachrichten } = useQuery({ queryKey: websiteSchluessel.nachrichten(), queryFn: ladeKontaktnachrichten, enabled: sichtbar("messages"), ...leise });
  const { data: antworten } = useQuery({ queryKey: websiteSchluessel.antworten(), queryFn: ladeKontaktantworten, enabled: sichtbar("messages"), ...leise });
  const { data: fristen } = useQuery({ queryKey: fristSchluessel.liste(), queryFn: ladeFristen, enabled: sichtbar("fristen"), ...leise });
  return {
    applications: antraege?.filter((a) => a.status === "pending").length,
    messages: antworten && nachrichten && wartendeAnfragen(nachrichten, antworten).length,
    fristen: fristen?.filter((f) => !f.done_at && tageBis(f.due_date) <= f.remind_days).length,
  };
}

/** Wer einen der deutschen Texte pflegt, darf ihn auch übersetzen. */
const RAHMENRECHTE = ["site.layout_edit", "site.content_edit", "site_images.manage", "gallery.manage", "visitor_highlights.manage", "epoch_sources.manage"] as const;

const zuReiter = (id: AdminTab) => `/intern/verwaltung?reiter=${id}`;

/**
 * Die Verwaltung: Übersicht aller Bereiche und, nach einem Klick, der Bereich selbst.
 *
 * Welcher Bereich offen ist, steht in der Adresse (`?reiter=`), damit „Zurück“
 * im Browser wieder zur Übersicht führt.
 */
export default function Admin() {
  const { hasPermission } = useAuth();
  const canAdmin = hasPermission("admin.access");
  const canMembers = hasPermission("members.manage");
  const canRoles = hasPermission("roles.manage");
  const canAudit = hasPermission("audit.view");
  const canOrganisation = hasPermission("club.settings") || hasPermission("system.settings");
  const { data: module } = useModule();
  const woerter = useWoerter();
  const einrichtungOffen = !useBranding().setup_done_at;
  // Den Eingangskorb gibt es nur, wenn die Dateien in SharePoint liegen.
  const { data: dateiablage } = useDateiablageVerbindung({ enabled: canAdmin });

  const [params] = useSearchParams();
  const navigate = useNavigate();
  const oeffne = (ziel: string) => navigate(`/intern/verwaltung?reiter=${ziel}`);
  const mitLeiste = useBreit();
  const [alle, setAlle] = useAlle();
  const [suche, setSuche] = useState("");
  const [aufgeklappt, setAufgeklappt] = useState<Gruppenschluessel | null>(null);
  const reiter = params.get("reiter") as AdminTab | null;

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
    ...(RAHMENRECHTE.some(hasPermission) ? [
      { id: "uebersetzungen" as const, gruppe: "website", label: "Übersetzungen", icon: Languages, desc: "Andere Sprachen: Seiten, Menü, Bilder, Quellen" },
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
    ...(hasPermission("contributions.manage") ? [
      { id: "kasse" as const, gruppe: "verein", label: "Kasse", icon: HandCoins, desc: "Beiträge der Mitglieder: wer hat bezahlt", module: "contributions" },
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
      { id: "beitraege" as const, gruppe: "intern", label: "Beitragsstufen", icon: Coins, desc: "Beitragsmodell, Bankverbindung, Stufen", module: "contributions" },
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

  const sichtbareTabs = onlyActive(alleTabs, module);
  const wartet = useWartendes((id) => canAdmin && sichtbareTabs.some((t) => t.id === id));

  // Die Einrichtung bleibt über ihre Adresse erreichbar, auch wenn sie abgeschlossen ist.
  const offen = sichtbareTabs.some((t) => t.id === reiter) || reiter === "einrichtung" ? reiter : null;
  const offenerTitel = sichtbareTabs.find((t) => t.id === offen)?.label ?? "Einrichtung";
  const offeneGruppe = (sichtbareTabs.find((t) => t.id === offen)?.gruppe ?? "technik") as Gruppenschluessel;

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
    setAufgeklappt(offen ? offeneGruppe : null);
    if (offen) setSuche("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offen]);

  // Die Führung zeigt auf Zeilen der Übersicht; auf dem Handy muss deren Gruppe offen sein.
  useEffect(() => {
    const hoeren = (e: Event) => {
      const anker = (e as CustomEvent<{ anker?: string }>).detail?.anker;
      const tab = alleTabs.find((t) => `kachel-${t.id}` === anker);
      if (!tab) return;
      if (offen) navigate("/intern/verwaltung");
      setSuche("");
      setTimeout(() => setAufgeklappt(tab.gruppe as Gruppenschluessel));
    };
    window.addEventListener("tour-anker", hoeren);
    return () => window.removeEventListener("tour-anker", hoeren);
  });

  const flaeche = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = flaeche.current;
    if (!el) return;
    // Viele Bausteine wiederholen den Namen des Bereichs als eigene Überschrift.
    const pruefen = () => el.querySelectorAll("h2,h3").forEach((h) => {
      const text = [...h.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").trim();
      h.classList.toggle("doppelt", text === offenerTitel);
    });
    pruefen();
    const beobachter = new MutationObserver(pruefen);
    beobachter.observe(el, { childList: true, subtree: true });
    return () => beobachter.disconnect();
  }, [offen, offenerTitel]);

  const schranke = useRechteschranke(canAdmin);
  if (schranke) return schranke;

  const titel: Record<Gruppenschluessel, string> = {
    personen: "Mitglieder und Anfragen", website: "Öffentliche Website", intern: "Mitgliederbereich",
    verein: woerter.leitungsgruppe, system: "Allgemeine Einstellungen", technik: "Technik",
  };
  const gruppen = (["personen", "website", "intern", "verein", "system", "technik"] as const)
    .map((schluessel): Gruppe => ({ schluessel, titel: titel[schluessel], icon: GRUPPENBILD[schluessel], tabs: sichtbareTabs.filter((t) => t.gruppe === schluessel) }))
    .filter((g) => g.tabs.length > 0);

  const zahl = (id: AdminTab) => (wartet[id] ? <u>{wartet[id]}<span className="sr-only"> offen</span></u> : null);

  return (
    <section className={`start verw ${mitLeiste ? "mit-leiste" : ""}`}>
      <div className="rahmen">
        {mitLeiste && (offen
          ? <Bereichsleiste gruppen={gruppen} offen={offen} aufgeklappt={aufgeklappt} setAufgeklappt={setAufgeklappt} zahl={zahl} />
          : <Leiste alle={alle} setAlle={setAlle} />)}

        <div className="inhalt">
          {!mitLeiste && <Rueckweg imBereich={!!offen} />}
          {offen ? (
            <>
              <header>
                <h1>{offenerTitel}</h1>
              </header>
              <div ref={flaeche} className={`flaeche b-${offen} ${EIGENE_KARTEN.has(offen) ? "frei" : ""}`}>
                <Suspense fallback={<ReiterLaedt />}>
                {offen === "members" && canMembers && <MemberRegistry />}
                {offen === "applications" && canMembers && <MemberApplicationsAdmin />}
                {offen === "messages" && <ContactMessages />}
                {offen === "sitepages" && (hasPermission("site.content_edit") || hasPermission("site.layout_edit")) && <SitePagesAdmin />}
                {offen === "neuewebsite" && RECHTE_VORSCHAU.some(hasPermission) && <NeueWebsiteAdmin />}
                {offen === "uebersetzungen" && RAHMENRECHTE.some(hasPermission) && <Uebersetzungen />}
                {offen === "menue" && hasPermission("site.layout_edit") && <MenueAdmin />}
                {offen === "kategorien" && (hasPermission("site.content_edit") || hasPermission("gallery.manage")) && <KategorienAdmin />}
                {offen === "einrichtung" && hasPermission("system.settings") && (
                  <Einrichtungsassistent oeffne={oeffne} />
                )}
                {offen === "erscheinungsbild" && hasPermission("system.settings") && <ErscheinungsbildAdmin />}
                {offen === "vorlagen" && canOrganisation && <VorlagenAdmin />}
                {offen === "aufnahmeantrag" && canOrganisation && <AufnahmeantragAdmin />}
                {offen === "profilfelder" && canOrganisation && <ProfilfelderAdmin />}
                {offen === "beitraege" && canOrganisation && <ErscheinungsbildAdmin teil="beitraege" />}
                {offen === "kasse" && hasPermission("contributions.manage") && <div className="seite"><Kasse /></div>}
                {offen === "bibliothek" && hasPermission("library.manage") && <BibliothekPflege eingebettet />}
                {offen === "nachweise" && (hasPermission("certificates.manage") || hasPermission("certificates.view")) && <NachweiseAdmin />}
                {offen === "fristen" && hasPermission("deadlines.manage") && <FristenAdmin />}
                {offen === "einwilligungen" && hasPermission("consents.manage") && <EinwilligungenAdmin />}
                {offen === "module" && hasPermission("system.modules") && <ModuleAdmin />}
                {offen === "erstesschritte" && canOrganisation && <OnboardingAdmin />}
                {offen === "gallery" && hasPermission("gallery.manage") && <GalleryAdmin />}
                {offen === "sources" && hasPermission("epoch_sources.manage") && <EpochenListeAdmin art="quellen" />}
                {offen === "visitor" && hasPermission("visitor_highlights.manage") && <EpochenListeAdmin art="besucherpunkte" />}
                {offen === "personas" && hasPermission("personas.publish") && <PersonaPublishAdmin />}
                {offen === "embed" && hasPermission("system.integrations") && <EmbedAdmin />}
                {offen === "ablage" && hasPermission("system.integrations") && <FileStorageAdmin />}
                {offen === "forum" && hasPermission("forum.categories_manage") && <ForumCategoriesAdmin />}
                {offen === "dokumentablagen" && hasPermission("documents.manage") && <DokumentkategorienAdmin />}
                {offen === "rollen" && canRoles && <RollenAdmin />}
                {offen === "permissions" && canRoles && <RolesPermissionsPanel />}
                {offen === "audit" && canAudit && <AuditLogPanel />}
                {offen === "formtemplate" && hasPermission("events.moderate") && <FormTemplateAdmin />}
                </Suspense>
              </div>
            </>
          ) : (
            <Uebersicht gruppen={gruppen} suche={suche} setSuche={setSuche} aufgeklappt={aufgeklappt} setAufgeklappt={setAufgeklappt} oeffne={oeffne} zahl={zahl} />
          )}
        </div>
      </div>
    </section>
  );
}

/** Der Weg zurück in den Mitgliederbereich, wo die Leiste fehlt; in einem Bereich steht die Verwaltung dazwischen. */
function Rueckweg({ imBereich }: { imBereich: boolean }) {
  return (
    <nav className="rueckweg" aria-label="Zurück">
      <Link to="/intern" className="zurueck"><ChevronLeft aria-hidden strokeWidth={1.7} />Übersicht</Link>
      {imBereich && <Link to="/intern/verwaltung" className="zurueck">Verwaltung</Link>}
    </nav>
  );
}

type Klappen = { aufgeklappt: Gruppenschluessel | null; setAufgeklappt: (g: Gruppenschluessel | null) => void };

/** Alle Bereiche der Verwaltung nach Gruppen, darüber die Suche. */
function Uebersicht({ gruppen, suche, setSuche, aufgeklappt, setAufgeklappt, oeffne, zahl }: Klappen & {
  gruppen: Gruppe[]; suche: string; setSuche: (s: string) => void; oeffne: (id: string) => void; zahl: (id: AdminTab) => JSX.Element | null;
}) {
  const spalten = useBreit(700);
  const wort = suche.trim().toLowerCase();
  const passt = (t: Gruppe["tabs"][number]) => `${t.label} ${t.desc} ${SUCHWORTE[t.id] ?? ""}`.toLowerCase().includes(wort);
  // Nebeneinander stehen Gruppen ähnlicher Länge, damit die Reihen gemeinsam enden.
  const reihenfolge: Gruppenschluessel[] = ["personen", "verein", "technik", "website", "intern", "system"];
  const geordnet = spalten ? [...gruppen].sort((a, b) => reihenfolge.indexOf(a.schluessel) - reihenfolge.indexOf(b.schluessel)) : gruppen;
  const treffer = wort ? geordnet.flatMap((g) => g.tabs.filter(passt).map((t) => ({ ...t, gruppe: g.titel }))) : [];

  return (
    <>
      <header>
        <div>
          <h1>Verwaltung</h1>
          <TourKnopf tour="verwaltung" titel="Rundgang" />
        </div>
        <form role="search" onSubmit={(e) => { e.preventDefault(); if (treffer[0]) oeffne(treffer[0].id); }}>
          <Search aria-hidden strokeWidth={1.7} />
          <input type="search" data-tour="verwaltung-suche" value={suche} onChange={(e) => setSuche(e.target.value)} placeholder="Was willst du ändern?" aria-label="Verwaltung durchsuchen" />
        </form>
      </header>
      <NeuHier tour="verwaltung" text="Zum ersten Mal in der Verwaltung? Kurz gezeigt, was hier wo liegt." />

      {wort ? (
        <div className="treffer" aria-live="polite">
          {treffer.map((t) => (
            <Link key={t.id} to={zuReiter(t.id)} className="zeile">
              <span><b>{t.label}</b><small>{t.desc}</small></span>{zahl(t.id)}<ChevronRight aria-hidden strokeWidth={1.7} />
            </Link>
          ))}
          {treffer.length === 0 && <p className="ruhig">Dazu gibt es hier nichts. Versuch es mit einem anderen Wort.</p>}
        </div>
      ) : (
        <div className="gruppen">
          {geordnet.map((g) => {
            const auf = spalten || aufgeklappt === g.schluessel;
            const kopf = <><g.icon aria-hidden strokeWidth={1.7} /><span>{g.titel}</span></>;
            const wartend = !auf && g.tabs.some((t) => zahl(t.id));
            return (
              <section key={g.schluessel}>
                <h2>
                  {spalten ? kopf : (
                    <button type="button" aria-expanded={auf} onClick={() => setAufgeklappt(auf ? null : g.schluessel)}>
                      {kopf}{wartend && <i className="punkt"><span className="sr-only">Hier wartet etwas</span></i>}
                      {auf ? <Minus aria-hidden strokeWidth={1.7} /> : <Plus aria-hidden strokeWidth={1.7} />}
                    </button>
                  )}
                </h2>
                {auf && (
                  <ul>
                    {g.tabs.map((t) => (
                      <li key={t.id}>
                        <Link to={zuReiter(t.id)} data-tour={`kachel-${t.id}`} title={t.desc}>
                          <span>{t.label}</span>{zahl(t.id)}<ChevronRight aria-hidden strokeWidth={1.7} />
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}

/** Die Leiste links, solange ein Bereich offen ist: zurück zur Übersicht oder gleich in den nächsten Bereich. */
function Bereichsleiste({ gruppen, offen, aufgeklappt, setAufgeklappt, zahl }: Klappen & {
  gruppen: Gruppe[]; offen: AdminTab; zahl: (id: AdminTab) => JSX.Element | null;
}) {
  const [schmal, setSchmal] = useSchmal();
  return (
    <Leistenrahmen name="Bereiche der Verwaltung" schmal={schmal} setSchmal={setSchmal}>
      {/* Eingeklappt stünde der Zurück-Pfeil neben dem Pfeil zum Ausklappen, deshalb dort das Zahnrad. */}
      <Link to="/intern/verwaltung" className="hoch" data-name="Verwaltung">{schmal ? <Settings aria-hidden strokeWidth={1.7} /> : <ChevronLeft aria-hidden strokeWidth={1.7} />}<span>Verwaltung</span></Link>
      {gruppen.map((g) => {
        const auf = !schmal && aufgeklappt === g.schluessel;
        const hier = g.tabs.some((t) => t.id === offen);
        // Eingeklappt ist für die Bereiche einer Gruppe kein Platz: Ein Klick öffnet die Leiste an dieser Stelle.
        const klick = () => { if (schmal) setSchmal(false); setAufgeklappt(auf ? null : g.schluessel); };
        return (
          <div key={g.schluessel} className="gruppe">
            <button type="button" className={hier ? "hier" : undefined} data-name={g.titel} aria-expanded={auf} onClick={klick}>
              <g.icon aria-hidden strokeWidth={1.7} /><span>{g.titel}</span>
              {!auf && g.tabs.some((t) => zahl(t.id)) && <i className="punkt"><span className="sr-only">Hier wartet etwas</span></i>}
            </button>
            {auf && g.tabs.map((t) => (
              <Link key={t.id} to={zuReiter(t.id)} aria-current={t.id === offen ? "page" : undefined}><span>{t.label}</span>{zahl(t.id)}</Link>
            ))}
          </div>
        );
      })}
    </Leistenrahmen>
  );
}
