import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { PASSWORT_LAENGE } from "@/lib/passwort";
import { Loader2 } from "lucide-react";
import { Haken } from "@/components/ui/haken";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import SEO from "@/components/SEO";
import { useBranding } from "@/hooks/useBranding";
import { Zugangskarte, Zugangsknopf, ZUGANGSFORMULAR, Zugangsmitte } from "@/components/Zugangskarte";

const ResetPassword = () => {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [verifying, setVerifying] = useState(true);
  const [success, setSuccess] = useState(false);
  const [isRecovery, setIsRecovery] = useState(false);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { toast } = useToast();
  const { org_short_name } = useBranding();
  const kopf = <SEO title={`Neues Passwort setzen – ${org_short_name}`} noindex />;

  const code = searchParams.get("token_hash");
  const art = searchParams.get("type") === "invite" ? "invite" : "recovery";
  const mitCode = !!code && ["invite", "recovery"].includes(searchParams.get("type") ?? "");

  useEffect(() => {
    if (!mitCode) {
      // Ältere Links tragen den Typ im Teil hinter der Raute; die Anmeldung
      // daraus meldet der Dienst als Ereignis.
      if (window.location.hash.includes("type=recovery")) setIsRecovery(true);
      setVerifying(false);
      const { data: { subscription } } = supabase.auth.onAuthStateChange((ereignis) => {
        if (ereignis === "PASSWORD_RECOVERY") setIsRecovery(true);
      });
      return () => subscription.unsubscribe();
    }
    let abgebrochen = false;
    supabase.auth.verifyOtp({ token_hash: code!, type: art }).then(({ error }) => {
      if (abgebrochen) return;
      setIsRecovery(!error);
      setVerifying(false);
    });
    return () => { abgebrochen = true; };
  }, [code, art, mitCode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirm) {
      toast({ title: "Passwörter stimmen nicht überein", variant: "destructive" });
      return;
    }
    if (password.length < PASSWORT_LAENGE) {
      toast({ title: `Passwort muss mindestens ${PASSWORT_LAENGE} Zeichen haben`, variant: "destructive" });
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (error) {
      toast({ title: "Fehler", description: error.message, variant: "destructive" });
    } else {
      setSuccess(true);
      setTimeout(() => navigate("/intern"), 2000);
    }
  };

  if (verifying) {
    return (
      <Zugangsmitte>
        {kopf}
        <div className="text-center space-y-3">
          <Loader2 size={32} className="mx-auto animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">Link wird überprüft …</p>
        </div>
      </Zugangsmitte>
    );
  }

  if (!isRecovery) {
    return (
      <Zugangsmitte>
        {kopf}
        <div className="text-center text-muted-foreground">
          <h1 className="text-base font-normal">Ungültiger oder abgelaufener Link.</h1>
          <button onClick={() => navigate("/login")} className="mt-4 text-primary hover:underline text-sm">
            Zurück zur Anmeldung
          </button>
        </div>
      </Zugangsmitte>
    );
  }

  if (success) {
    return (
      <Zugangsmitte>
        {kopf}
        <div className="text-center space-y-3">
          <Haken kreis size={48} className="mx-auto text-primary" />
          <h1 className="font-serif text-xl font-bold">Passwort geändert!</h1>
          <p className="text-sm text-muted-foreground">Du wirst weitergeleitet …</p>
        </div>
      </Zugangsmitte>
    );
  }

  return (
    <Zugangskarte titel="Neues Passwort setzen">
      {kopf}
        <form onSubmit={handleSubmit} className={ZUGANGSFORMULAR}>
          <div>
            <label htmlFor="reset-new-password" className="text-sm font-medium mb-1.5 block">Neues Passwort</label>
            <input
              id="reset-new-password"
              type="password"
              autoComplete="new-password"
              aria-describedby="reset-regel"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              placeholder="••••••••"
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            />
            {/* Die Regel vorher nennen, nicht erst in der Fehlermeldung danach. */}
            <p id="reset-regel" className="text-xs text-muted-foreground mt-1.5">Mindestens {PASSWORT_LAENGE} Zeichen.</p>
          </div>
          <div>
            <label htmlFor="reset-confirm-password" className="text-sm font-medium mb-1.5 block">Passwort bestätigen</label>
            <input
              id="reset-confirm-password"
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              required
              placeholder="••••••••"
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            />
          </div>
          <Zugangsknopf laeuft={loading}>Passwort ändern</Zugangsknopf>
        </form>
    </Zugangskarte>
  );
};

export default ResetPassword;
