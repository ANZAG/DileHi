import { Suspense, useEffect, useState } from "react";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { AuthProvider } from "@/hooks/useAuth";
import Layout from "./components/Layout";
import ScrollToTop from "./components/ScrollToTop";
import Seitenwechsel from "./components/Seitenwechsel";
import SeitenVoraus, { type VorabSeite } from "./components/SeitenVoraus";
import ProtectedRoute from "./components/ProtectedRoute";
import Bibliothekszugang from "./components/bibliothek/Bibliothekszugang";
import ErrorBoundary from "./components/ErrorBoundary";
import ModuleRoute from "./components/ModuleRoute";
import { Werkstattseite } from "./neu/components/werkstatt/Werkstattseite";
import { zwischenspeicherLeeren } from "./lib/recovery";
import { neuerAbfrageClient } from "./lib/abfragen";
import { lazyPage } from "./lib/nachladen";
import { NEUE_ANSICHT } from "./lib/neueAnsicht";
import AppUpdatePrompt from "./components/AppUpdatePrompt";
import InstallHint from "./components/InstallHint";
import SprachWeiche from "./components/SprachWeiche";
import { ZUSATZSPRACHEN, nurDeutsch, pfadOhneSprache } from "./lib/sprachen.mjs";
import { Ladekreis } from "@/components/ui/ladekreis";

// Alle übrigen Seiten werden erst beim Aufruf nachgeladen. Das hält vor allem
// den Mitgliederbereich aus dem ersten Laden heraus – dort hängen Leaflet
// (Mitgliederkarte), Drag-and-drop (Formular-Baukasten, Verwaltung) und der
// Markdown-Renderer (Versammlungen) dran, den ein Gast nie braucht.
const Kontakt              = lazyPage(() => import("./pages/Kontakt"));
const Login                = lazyPage(() => import("./pages/Login"));
const Einrichtung          = lazyPage(() => import("./pages/Einrichtung"));
const ResetPassword        = lazyPage(() => import("./pages/ResetPassword"));
const ClaudeZustimmung     = lazyPage(() => import("./pages/ClaudeZustimmung"));
const EventRegistration    = lazyPage(() => import("./pages/EventRegistration"));
const MembershipApplication = lazyPage(() => import("./pages/MembershipApplication"));
const SeiteAnzeigen        = lazyPage(() => import("./pages/SeiteAnzeigen"));

const Dashboard            = lazyPage(() => (NEUE_ANSICHT ? import("./neu/pages/intern/Dashboard") : import("./pages/intern/Dashboard")));
const SeitenEditor         = lazyPage(() => NEUE_ANSICHT ? import("./neu/pages/intern/SeitenEditor") : import("./pages/intern/SeitenEditor"));
const UebersetzungsEditor  = lazyPage(() => NEUE_ANSICHT ? import("./neu/pages/intern/UebersetzungsEditor") : import("./pages/intern/UebersetzungsEditor"));
const Forum                = lazyPage(() => (NEUE_ANSICHT ? import("./neu/pages/intern/Forum") : import("./pages/intern/Forum")));
const ForumCategory        = lazyPage(() => (NEUE_ANSICHT ? import("./neu/pages/intern/ForumCategory") : import("./pages/intern/ForumCategory")));
const ForumThread          = lazyPage(() => (NEUE_ANSICHT ? import("./neu/pages/intern/ForumThread") : import("./pages/intern/ForumThread")));
const Profile              = lazyPage(() => (NEUE_ANSICHT ? import("./neu/pages/intern/Profile") : import("./pages/intern/Profile")));
const Konto                = lazyPage(() => import("./pages/intern/Konto"));
const Sources              = lazyPage(() => (NEUE_ANSICHT ? import("./neu/pages/intern/Sources") : import("./pages/intern/Sources")));
const Scannen              = lazyPage(() => import("./pages/intern/Scannen"));
const Announcements        = lazyPage(() => (NEUE_ANSICHT ? import("./neu/pages/intern/Announcements") : import("./pages/intern/Announcements")));
const Elections            = lazyPage(() => (NEUE_ANSICHT ? import("./neu/pages/intern/Elections") : import("./pages/intern/Elections")));
const EventsPage           = lazyPage(() => (NEUE_ANSICHT ? import("./neu/pages/intern/Events") : import("./pages/intern/Events")));
const Admin                = lazyPage(() => (NEUE_ANSICHT ? import("./neu/pages/intern/Admin") : import("./pages/intern/Admin")));
const AuditLog             = lazyPage(() => import("./pages/intern/AuditLog"));
const RolesPermissions     = lazyPage(() => import("./pages/intern/RolesPermissions"));
const Documents            = lazyPage(() => (NEUE_ANSICHT ? import("./neu/pages/intern/Documents") : import("./pages/intern/Documents")));
const Contributions        = lazyPage(() => (NEUE_ANSICHT ? import("./neu/pages/intern/Contributions") : import("./pages/intern/Contributions")));
const MemberMap            = lazyPage(() => (NEUE_ANSICHT ? import("./neu/pages/intern/MemberMap") : import("./pages/intern/MemberMap")));
const Inventar             = lazyPage(() => import("./pages/intern/Inventar"));
const BibliothekStart      = lazyPage(() => NEUE_ANSICHT ? import("./neu/pages/intern/bibliothek/Start") : import("./pages/intern/bibliothek/Start"));
const BibliothekDarstellung = lazyPage(() => NEUE_ANSICHT ? import("./neu/pages/intern/bibliothek/Darstellung") : import("./pages/intern/bibliothek/Darstellung"));
const BibliothekKarte      = lazyPage(() => import("./pages/intern/bibliothek/Karte"));
const BibliothekThema      = lazyPage(() => NEUE_ANSICHT ? import("./neu/pages/intern/bibliothek/Thema") : import("./pages/intern/bibliothek/Thema"));
const BibliothekPruefliste = lazyPage(() => import("./pages/intern/bibliothek/Pruefliste"));
const BibliothekQuellen    = lazyPage(() => import("./pages/intern/bibliothek/Register").then((m) => ({ default: m.BibliothekQuellen })));
const BibliothekQuelle     = lazyPage(() => import("./pages/intern/bibliothek/Register").then((m) => ({ default: m.BibliothekQuelle })));
const BibliothekTafel      = lazyPage(() => import("./pages/intern/bibliothek/Register").then((m) => ({ default: m.BibliothekTafel })));
const BibliothekFreigabe   = lazyPage(() => import("./pages/BibliothekFreigabe"));
const BibliothekSeite      = lazyPage(() => import("./pages/intern/bibliothek/Register").then((m) => ({ default: m.BibliothekSeite })));
const BibliothekSpieldruck = lazyPage(() => import("./neu/pages/intern/bibliothek/Spieldruck"));
const WerkstattUebersicht = lazyPage(() => import("./neu/pages/intern/bibliothek/werkstatt/Uebersicht"));
const WerkstattVorgang    = lazyPage(() => import("./neu/pages/intern/bibliothek/werkstatt/Vorgang"));
const WerkstattAntrag     = lazyPage(() => import("./neu/pages/intern/bibliothek/werkstatt/Antrag"));
const WerkstattLesen      = lazyPage(() => import("./neu/pages/intern/bibliothek/werkstatt/Lesen"));
const Beschluesse          = lazyPage(() => import("./pages/intern/Beschluesse"));
const Zeltplaner           = lazyPage(() => (NEUE_ANSICHT ? import("./neu/pages/intern/Zeltplaner") : import("./pages/intern/Zeltplaner")));
const Vereinszelte         = lazyPage(() => (NEUE_ANSICHT ? import("./neu/pages/intern/Vereinszelte") : import("./pages/intern/Vereinszelte")));
const Auslagen             = lazyPage(() => (NEUE_ANSICHT ? import("./neu/pages/intern/Auslagen") : import("./pages/intern/Auslagen")));
const Zuwendungen          = lazyPage(() => import("./pages/intern/Zuwendungen"));
// Formular und Anmeldungen liegen auf einer Seite mit zwei Reitern. Beide
// Adressen bleiben gueltig und waehlen nur den Reiter vor.
const EventFormPage        = lazyPage(() => (NEUE_ANSICHT ? import("./neu/pages/intern/EventFormPage") : import("./pages/intern/EventFormPage")));
// Anmeldung fuer Mitglieder – gleiches Formular, aber im Mitgliederbereich
// statt auf der oeffentlichen Seite.
const EventRegistrationInternal = lazyPage(() => (NEUE_ANSICHT ? import("./neu/pages/intern/EventRegistrationInternal") : import("./pages/intern/EventRegistrationInternal")));
const Auswertungen         = lazyPage(() => (NEUE_ANSICHT ? import("./neu/pages/intern/Auswertungen") : import("./pages/intern/Auswertungen")));

const queryClient = neuerAbfrageClient();

/** Die Seiten, die fast jedes Mitglied bei einem Besuch öffnet, in der Reihenfolge der Leiste. */
const HAUPTSEITEN: VorabSeite[] = [
  { seite: Dashboard },
  { seite: EventsPage, modul: "events" },
  { seite: Announcements, modul: "announcements" },
  { seite: Forum, modul: "forum" },
  { seite: Elections, modul: "elections" },
  { seite: BibliothekStart, modul: "library" },
  { seite: Profile },
];

/**
 * Platzhalter, während eine Seite nachgeladen wird – gleiche Optik wie
 * ProtectedRoute.
 *
 * Mit einer Frist: Lädt ein Skript nie (etwa weil ein Verzeichnisschutz statt
 * der Datei eine Anmeldeseite liefert), drehte sich der Kreis sonst ewig, und
 * das Aufräumen in `recovery.ts` greift erst nach drei Neuladeversuchen. Nach
 * Ablauf steht dort, was zu tun ist.
 */
const GEDULD_MS = 12_000;

const PageLoader = () => {
  const [langsam, setLangsam] = useState(false);

  useEffect(() => {
    const uhr = setTimeout(() => setLangsam(true), GEDULD_MS);
    return () => clearTimeout(uhr);
  }, []);

  if (!langsam) {
    return <Ladekreis className="min-h-screen" />;
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-4 text-center">
      <p className="text-sm text-muted-foreground max-w-md">
        Das dauert länger als gewöhnlich. Meist hilft es, den Zwischenspeicher
        zu leeren und neu zu laden.
      </p>
      <button
        type="button"
        className="rounded-md border px-4 py-2 text-sm font-medium hover:bg-muted"
        onClick={() => {
          void zwischenspeicherLeeren().finally(() => window.location.reload());
        }}
      >
        Zwischenspeicher leeren und neu laden
      </button>
    </div>
  );
};

/**
 * Eine Adresse unter /en/… oder /fr/…, die keine der festen Routen ist.
 *
 * Meist eine Baukastenseite in dieser Sprache. Den Mitgliederbereich, die
 * Anmeldung und die Formulare gibt es nur auf Deutsch: Wer sie mit
 * Sprachkürzel aufruft, landet auf der deutschen Adresse statt auf einer
 * Fehlerseite.
 */
const SprachSeite = () => {
  const ort = useLocation();
  if (nurDeutsch(ort.pathname)) {
    return <Navigate to={pfadOhneSprache(`${ort.pathname}${ort.search}${ort.hash}`)} replace />;
  }
  return <SeiteAnzeigen />;
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <BrowserRouter>
        <AuthProvider>
          <ScrollToTop />
          <Seitenwechsel />
          <SeitenVoraus seiten={HAUPTSEITEN} />
          <SprachWeiche />
          <ErrorBoundary>
          <Layout>
            <Suspense fallback={<PageLoader />}>
              <Routes>
                {/* Auch die Startseite kommt aus dem Editor. Die Sammelroute
                    unten kann sie nicht bedienen: „/“ hat keinen Namen. */}
                <Route path="/" element={<SeiteAnzeigen slug="startseite" />} />
                <Route path="/kontakt" element={<Kontakt />} />
                <Route path="/login" element={<Login />} />
                <Route path="/oauth/zustimmung" element={<ClaudeZustimmung />} />
                {/* Nur in einer frischen Installation erreichbar – die Seite
                    leitet zur Anmeldung um, sobald ein Konto eine Rolle hat. */}
                <Route path="/einrichtung" element={<Einrichtung />} />
                <Route path="/passwort-zuruecksetzen" element={<ResetPassword />} />
                <Route path="/intern" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
                <Route path="/intern/profil" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
                <Route path="/intern/konto" element={<ProtectedRoute><Konto /></ProtectedRoute>} />
                <Route path="/intern/quellen" element={<ModuleRoute k="sources"><ProtectedRoute><Sources /></ProtectedRoute></ModuleRoute>} />
                <Route path="/intern/quellen/scannen" element={<ModuleRoute k="sources"><ProtectedRoute><Scannen /></ProtectedRoute></ModuleRoute>} />
                <Route path="/intern/forum" element={<ModuleRoute k="forum"><ProtectedRoute><Forum /></ProtectedRoute></ModuleRoute>} />
                <Route path="/intern/forum/thema/:threadId" element={<ModuleRoute k="forum"><ProtectedRoute><ForumThread /></ProtectedRoute></ModuleRoute>} />
                <Route path="/intern/forum/:slug" element={<ModuleRoute k="forum"><ProtectedRoute><ForumCategory /></ProtectedRoute></ModuleRoute>} />
                <Route path="/intern/versammlungen" element={<ModuleRoute k="announcements"><ProtectedRoute><Announcements /></ProtectedRoute></ModuleRoute>} />
                {/* Alte Adresse der Versammlungsseite; gespeicherte Links bleiben gueltig. */}
                <Route path="/intern/pinnwand" element={<Navigate to="/intern/versammlungen" replace />} />
                <Route path="/intern/veranstaltungen" element={<ModuleRoute k="events"><ProtectedRoute><EventsPage /></ProtectedRoute></ModuleRoute>} />
                <Route path="/intern/abstimmungen" element={<ModuleRoute k="elections"><ProtectedRoute><Elections /></ProtectedRoute></ModuleRoute>} />
                <Route path="/intern/verwaltung" element={<ProtectedRoute><Admin /></ProtectedRoute>} />
                <Route path="/intern/verwaltung/protokoll" element={<ProtectedRoute><AuditLog /></ProtectedRoute>} />
                <Route path="/intern/verwaltung/berechtigungen" element={<ProtectedRoute><RolesPermissions /></ProtectedRoute>} />
                <Route path="/intern/seiten/:pageId" element={<ProtectedRoute><SeitenEditor /></ProtectedRoute>} />
                {/* Dieselbe Seite in einer anderen Sprache (en, fr) – derselbe Baukasten. */}
                <Route path="/intern/seiten/:pageId/:sprache" element={<ProtectedRoute><UebersetzungsEditor /></ProtectedRoute>} />
                <Route path="/intern/dokumente" element={<ModuleRoute k="documents"><ProtectedRoute><Documents /></ProtectedRoute></ModuleRoute>} />

                <Route path="/intern/beitraege" element={<ModuleRoute k="contributions"><ProtectedRoute><Contributions /></ProtectedRoute></ModuleRoute>} />
                <Route path="/intern/karte" element={<ModuleRoute k="member_map"><ProtectedRoute><MemberMap /></ProtectedRoute></ModuleRoute>} />
                <Route path="/intern/inventar" element={<ModuleRoute k="inventory"><ProtectedRoute><Inventar /></ProtectedRoute></ModuleRoute>} />
                <Route path="/intern/bibliothek" element={<ModuleRoute k="library"><Bibliothekszugang><BibliothekStart /></Bibliothekszugang></ModuleRoute>} />
                <Route path="/intern/bibliothek/pflege" element={<Navigate to="/intern/verwaltung?reiter=bibliothek" replace />} />
                <Route path="/intern/bibliothek/quellen" element={<ModuleRoute k="library"><Bibliothekszugang><BibliothekQuellen /></Bibliothekszugang></ModuleRoute>} />
                <Route path="/intern/bibliothek/quelle/:id" element={<ModuleRoute k="library"><Bibliothekszugang><BibliothekQuelle /></Bibliothekszugang></ModuleRoute>} />
                <Route path="/intern/bibliothek/tafel/:id" element={<ModuleRoute k="library"><Bibliothekszugang><BibliothekTafel /></Bibliothekszugang></ModuleRoute>} />
                <Route path="/intern/bibliothek/karte/:id" element={<ModuleRoute k="library"><Bibliothekszugang><BibliothekKarte /></Bibliothekszugang></ModuleRoute>} />
                <Route path="/intern/bibliothek/seite/:slug" element={<ModuleRoute k="library"><Bibliothekszugang><BibliothekSeite /></Bibliothekszugang></ModuleRoute>} />
                <Route path="/intern/bibliothek/thema/:id" element={<ModuleRoute k="library"><Bibliothekszugang><BibliothekThema /></Bibliothekszugang></ModuleRoute>} />
                <Route path="/intern/bibliothek/spiel/:kapitel/:spiel" element={<ModuleRoute k="library"><Bibliothekszugang><BibliothekSpieldruck /></Bibliothekszugang></ModuleRoute>} />
                <Route path="/intern/bibliothek/werkstatt" element={<Werkstattseite><WerkstattUebersicht /></Werkstattseite>} />
                <Route path="/intern/bibliothek/werkstatt/:id" element={<Werkstattseite><WerkstattVorgang /></Werkstattseite>} />
                <Route path="/intern/bibliothek/werkstatt/:id/antrag" element={<Werkstattseite><WerkstattAntrag /></Werkstattseite>} />
                <Route path="/intern/bibliothek/werkstatt/:id/lesen" element={<Werkstattseite><WerkstattLesen /></Werkstattseite>} />
                <Route path="/intern/bibliothek/:darstellung/pruefliste" element={<ModuleRoute k="library"><Bibliothekszugang><BibliothekPruefliste /></Bibliothekszugang></ModuleRoute>} />
                <Route path="/intern/bibliothek/:darstellung" element={<ModuleRoute k="library"><Bibliothekszugang><BibliothekDarstellung /></Bibliothekszugang></ModuleRoute>} />
                <Route path="/intern/beschluesse" element={<ModuleRoute k="resolutions"><ProtectedRoute><Beschluesse /></ProtectedRoute></ModuleRoute>} />
                <Route path="/intern/zeltplaner" element={<ModuleRoute k="camp_logistics"><ProtectedRoute><Zeltplaner /></ProtectedRoute></ModuleRoute>} />
                <Route path="/intern/zeltplaner/vereinszelte" element={<ModuleRoute k="camp_logistics"><ProtectedRoute><Vereinszelte /></ProtectedRoute></ModuleRoute>} />
                <Route path="/intern/auslagen" element={<ModuleRoute k="expense_claims"><ProtectedRoute><Auslagen /></ProtectedRoute></ModuleRoute>} />
                <Route path="/intern/zuwendungen" element={<ModuleRoute k="donation_receipts"><ProtectedRoute><Zuwendungen /></ProtectedRoute></ModuleRoute>} />
                <Route path="/intern/veranstaltungen/:eventId/formular" element={<ModuleRoute k="event_forms"><ProtectedRoute><EventFormPage initialTab="formular" /></ProtectedRoute></ModuleRoute>} />
                <Route path="/intern/veranstaltungen/:eventId/auswertung" element={<ModuleRoute k="event_forms"><ProtectedRoute><EventFormPage initialTab="anmeldungen" /></ProtectedRoute></ModuleRoute>} />
                <Route path="/intern/veranstaltungen/:eventId/anmeldung" element={<ModuleRoute k="event_forms"><ProtectedRoute><EventRegistrationInternal /></ProtectedRoute></ModuleRoute>} />
                <Route path="/intern/auswertungen" element={<ModuleRoute k="event_forms"><ProtectedRoute><Auswertungen /></ProtectedRoute></ModuleRoute>} />

                <Route path="/anmeldung/:token" element={<ModuleRoute k="event_forms"><EventRegistration /></ModuleRoute>} />
                <Route path="/freigabe/:token" element={<ModuleRoute k="library"><BibliothekFreigabe /></ModuleRoute>} />
                <Route path="/mitglied-werden" element={<ModuleRoute k="applications"><MembershipApplication /></ModuleRoute>} />
                {/* Die öffentlichen Seiten in den anderen Sprachen: dieselben
                    Namen, das Sprachkürzel davor (src/lib/sprachen.mjs). */}
                {ZUSATZSPRACHEN.map((s) => [
                  <Route key={s} path={`/${s}`} element={<SeiteAnzeigen slug="startseite" />} />,
                  <Route key={`${s}-kontakt`} path={`/${s}/kontakt`} element={<Kontakt />} />,
                  <Route key={`${s}-seite`} path={`/${s}/*`} element={<SprachSeite />} />,
                ])}
                {/* Ganz am Ende: Was keine feste Route trifft, koennte eine im
                    Editor gebaute Seite sein. Gibt es sie nicht, zeigt
                    SeiteAnzeigen selbst die 404-Seite. */}
                <Route path="*" element={<SeiteAnzeigen />} />
              </Routes>
            </Suspense>
            <AppUpdatePrompt />
            <InstallHint />
          </Layout>
          </ErrorBoundary>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
