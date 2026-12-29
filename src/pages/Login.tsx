import { useEffect, useRef, useState } from "react";
import { useNavigate, Navigate, Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useBranding, useWoerter } from "@/hooks/useBranding";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { einstellungSchluessel, ladeEinrichtungNoetig } from "@/daten/einstellungen";
import { useToast } from "@/hooks/use-toast";
import { weiterNachAnmeldung } from "@/lib/weiter";
import SEO from "@/components/SEO";
import { Zugangskarte, Zugangsknopf, ZUGANGSFORMULAR } from "@/components/Zugangskarte";
import { anmeldefehler, type Anmeldefehler } from "@/lib/anmeldefehler";

const Login = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotLoading, setForgotLoading] = useState(false);
  const { signIn, user } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();

  // An wen sich jemand wenden soll, dessen Zugang gesperrt ist; ohne
  // hinterlegte Adresse bleibt der allgemeine Hinweis stehen.
  const { org_email, org_short_name } = useBranding();
  const woerter = useWoerter();

  // Eine frische Installation hat noch kein Konto; der Hinweis zeigt den Weg
  // zur Einrichtung und verschwindet, sobald ein Konto eine Rolle hat.
  const { data: einrichtungNoetig } = useQuery({
    // Bei einem Fehler bleibt der Hinweis weg – aber „nein“ wird nicht
    // gemerkt: Unter demselben Schlüssel liest die Einrichtungsseite.
    queryKey: einstellungSchluessel.einrichtungNoetig(),
    queryFn: ladeEinrichtungNoetig,
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
  const anWen = org_email ? `wende dich an ${org_email}` : `wende dich an ${woerter.leitungsgruppe}`;

  // Einmal beim Öffnen – nicht noch einmal, wenn die Vereinsangaben nachkommen.
  const abmeldungGemeldet = useRef(false);
  useEffect(() => {
    if (abmeldungGemeldet.current) return;
    abmeldungGemeldet.current = true;
    if (new URLSearchParams(window.location.search).get("deactivated") === "1") {
      toast({
        title: "Zugang deaktiviert",
        description: `Dein Zugang wurde abgeschaltet. Bitte ${anWen}.`,
        variant: "destructive",
      });
    }
  }, [toast, anWen]);

  if (user) {
    return <Navigate to={weiterNachAnmeldung(window.location.search)} replace />;
  }

  const meldungen: Record<Anmeldefehler, { title: string; description: string }> = {
    gesperrt: { title: "Zugang deaktiviert", description: `Dein Konto ist derzeit deaktiviert. Bitte ${anWen}.` },
    zu_oft: { title: "Zu viele Versuche", description: "Warte ein paar Minuten und versuch es dann noch einmal." },
    nicht_erreichbar: { title: "Keine Verbindung", description: "Prüfe deine Internetverbindung und versuch es noch einmal." },
    falsch: { title: "Anmeldung fehlgeschlagen", description: "E-Mail oder Passwort ist falsch." },
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const { error } = await signIn(email, password);
    setLoading(false);
    if (error) {
      toast({ ...meldungen[anmeldefehler(error)], variant: "destructive" });
    } else {
      navigate(weiterNachAnmeldung(window.location.search));
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotEmail) return;
    setForgotLoading(true);
    try {
      const { error } = await supabase.functions.invoke("send-reset-email", {
        body: { email: forgotEmail },
      });
      if (error) throw error;
      toast({ variant: "erfolg", title: "E-Mail gesendet", description: "Falls die Adresse existiert, erhältst du einen Link zum Zurücksetzen." });
      setForgotMode(false);
    } catch {
      toast({ title: "Fehler", description: "Bitte versuche es später erneut.", variant: "destructive" });
    }
    setForgotLoading(false);
  };

  // Ohne eigenen Titel stünde im Reiter noch der der vorigen Seite.
  const kopf = (
    <SEO title={`${forgotMode ? "Passwort vergessen" : "Anmeldung"} – ${org_short_name}`} noindex />
  );

  if (forgotMode) {
    return (
      <Zugangskarte
        titel="Passwort vergessen"
        text="Gib deine E-Mail-Adresse ein, um einen Link zum Zurücksetzen zu erhalten."
      >
        {kopf}
          <form onSubmit={handleForgotPassword} className={ZUGANGSFORMULAR}>
            <div>
              <label htmlFor="forgot-email" className="text-sm font-medium mb-1.5 block">E-Mail</label>
              <input
                id="forgot-email"
                type="email"
                autoComplete="email"
                placeholder="name@beispiel.de"
                value={forgotEmail}
                onChange={(e) => setForgotEmail(e.target.value)}
                required
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              />
            </div>
            <Zugangsknopf laeuft={forgotLoading}>Link senden</Zugangsknopf>
            <button
              type="button"
              onClick={() => setForgotMode(false)}
              className="w-full text-sm text-muted-foreground hover:text-foreground flex items-center justify-center gap-1"
            >
              <ArrowLeft size={14} /> Zurück zur Anmeldung
            </button>
          </form>
      </Zugangskarte>
    );
  }

  return (
    <Zugangskarte titel="Mitgliederbereich" text="Der interne Bereich ist nur für Mitglieder zugänglich.">
      {kopf}
        {einrichtungNoetig && (
          <div className="mb-6 rounded-lg border border-primary/30 bg-primary/5 p-4 text-sm">
            <p className="font-medium mb-1">Diese Installation ist noch nicht eingerichtet.</p>
            <p className="text-muted-foreground">
              Es gibt noch kein Konto.{" "}
              <Link to="/einrichtung" className="text-primary underline">
                Ersten Zugang anlegen
              </Link>
            </p>
          </div>
        )}

        <form onSubmit={handleSubmit} className={ZUGANGSFORMULAR}>
          <div>
            <label htmlFor="login-email" className="text-sm font-medium mb-1.5 block">E-Mail</label>
            <input
              id="login-email"
              type="email"
              autoComplete="username"
              placeholder="name@beispiel.de"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            />
          </div>
          <div>
            <label htmlFor="login-password" className="text-sm font-medium mb-1.5 block">Passwort</label>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            />
          </div>
          <Zugangsknopf laeuft={loading}>Anmelden</Zugangsknopf>
          <button
            type="button"
            onClick={() => setForgotMode(true)}
            className="w-full text-sm text-muted-foreground hover:text-foreground"
          >
            Passwort vergessen?
          </button>
        </form>
    </Zugangskarte>
  );
};

export default Login;
