import { createContext, useContext, useEffect, useRef, useState, useCallback, ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { ladeIstAktiv, ladeRollenkatalog, ladeRollenVon } from "@/daten/mitglieder";
import { ladeRechteDerRolle, ladeRechteVon } from "@/daten/rollen";
import { listenspeicher } from "@/lib/listenspeicher";
import type { AuthError, User, Session } from "@supabase/supabase-js";

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  /** Alle Rollen des Kontos, z. B. ["vorstand", "mitglied"]. */
  roles: string[];
  /** Beschriftungen der Rollen aus der Datenbank, z. B. { vorstand: "Vorstand" }. */
  roleLabels: Record<string, string>;
  /** Hat das Konto irgendeine Rolle, ist also aktives Mitglied? */
  isMember: boolean;
  permissions: string[];
  /**
   * Sind Rollen und Rechte fertig geladen?
   *
   * `loading` sagt nur, ob die Sitzung steht; die Rechte kommen spaeter nach.
   * `permissions.length > 0` taugt dafuer nicht, denn eine Rolle ganz ohne
   * Rechte ist erlaubt.
   */
  permissionsLoaded: boolean;
  hasPermission: (permission: string) => boolean;
  signIn: (email: string, password: string) => Promise<{ error: AuthError | null }>;
  signOut: () => Promise<void>;
  impersonatingRole: string | null;
  startImpersonation: (role: string) => void;
  stopImpersonation: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [roles, setRoles] = useState<string[]>([]);
  const [roleLabels, setRoleLabels] = useState<Record<string, string>>({});
  const [permissions, setPermissions] = useState<string[]>([]);
  const [realPermissions, setRealPermissions] = useState<string[]>([]);
  const [impersonatingRole, setImpersonatingRole] = useState<string | null>(null);
  const [permissionsLoaded, setPermissionsLoaded] = useState(false);
  const queryClient = useQueryClient();

  const isMember = roles.length > 0;

  /** Für wen die Rechte geladen sind, und wann – damit nicht jede Rückkehr in den Tab alles neu lädt. */
  const geladen = useRef<{ userId: string; zeit: number } | null>(null);

  /**
   * Lädt Rollen und Rechte.
   *
   * Ein Netzfehler gilt nicht als „keine Rechte“: Was schon geladen war, bleibt;
   * beim ersten Laden wird zweimal nachgefasst, sonst sähe ein Mitglied aus wie
   * ein Fremder. Liest nur Setter und den Ref, ändert sich also nie – deshalb
   * darf die Anmeldung unten einmal beim Start darauf verweisen.
   */
  const fetchRolesAndPermissions = useCallback(async (userId: string, versuch = 0): Promise<void> => {
    // allSettled: Welche Abfrage gescheitert ist, entscheidet unten, was passiert.
    const [profil, rollen, katalog, rechte] = await Promise.allSettled([
      ladeIstAktiv(userId),
      ladeRollenVon(userId),
      ladeRollenkatalog(),
      ladeRechteVon(userId),
    ]);
    if (profil.status === "fulfilled" && profil.value === false) {
      await supabase.auth.signOut();
      return;
    }
    if (rollen.status === "rejected" || rechte.status === "rejected") {
      if (versuch < 2) {
        await new Promise((ok) => setTimeout(ok, 1500 * (versuch + 1)));
        return fetchRolesAndPermissions(userId, versuch + 1);
      }
      // Nichts überschreiben; nur das Warten beenden.
      setPermissionsLoaded(true);
      return;
    }
    setRoles(rollen.value);
    if (katalog.status === "fulfilled") {
      const labels: Record<string, string> = {};
      katalog.value.forEach((r) => {
        labels[r.key] = r.label;
      });
      setRoleLabels(labels);
    }
    const perms = rechte.value;
    setPermissions(perms);
    setRealPermissions(perms);
    setPermissionsLoaded(true);
    geladen.current = { userId, zeit: Date.now() };
  }, []);

  const startImpersonation = useCallback(async (role: string) => {
    // Bei einem Fehler bleibt alles, wie es ist.
    const rechteDerRolle = await ladeRechteDerRolle(role).catch(() => null);
    if (rechteDerRolle) {
      setPermissions(rechteDerRolle);
      setImpersonatingRole(role);
    }
  }, []);

  const stopImpersonation = useCallback(() => {
    setPermissions(realPermissions);
    setImpersonatingRole(null);
  }, [realPermissions]);

  const hasPermission = useCallback(
    (permission: string) => permissions.includes(permission),
    [permissions]
  );

  useEffect(() => {
    let initialized = false;

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (ereignis, session) => {
        // Auch wenn die Anmeldung abläuft: Auf dem Gerät bleibt nichts Internes liegen.
        if (ereignis === "SIGNED_OUT") void listenspeicher.leeren();
        setSession(session);
        setUser(session?.user ?? null);
        if (session?.user) {
          // Die Sitzung meldet sich bei jeder Rückkehr in den Tab und bei
          // jedem erneuerten Schlüssel. Nach fünf Minuten wird neu geladen,
          // damit eine entzogene Rolle bald greift.
          const stand = geladen.current;
          const frisch = stand && stand.userId === session.user.id && Date.now() - stand.zeit < 5 * 60_000;
          if (!frisch) setTimeout(() => fetchRolesAndPermissions(session.user.id), 0);
        } else {
          geladen.current = null;
          setRoles([]);
          setRoleLabels({});
          setPermissions([]);
          setPermissionsLoaded(false);
        }
        setLoading(false);
        initialized = true;
      }
    );

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!initialized) {
        setSession(session);
        setUser(session?.user ?? null);
        if (session?.user) {
          fetchRolesAndPermissions(session.user.id);
        }
        setLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, [fetchRolesAndPermissions]);

  // Wird das Konto deaktiviert, sofort abmelden.
  //
  // Kanalname mit Zufallsanteil und try/catch: supabase.channel() liefert bei
  // gleichem Namen den schon abonnierten Kanal, und .on() darauf wirft – hier
  // im AuthProvider hiesse das eine weisse Seite.
  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    try {
      channel = supabase
        .channel(`profile-active-${userId}-${Math.random().toString(36).slice(2)}`)
        .on(
          "postgres_changes",
          { event: "UPDATE", schema: "public", table: "profiles", filter: `id=eq.${userId}` },
          async (payload) => {
            const next = payload.new as { is_active?: boolean };
            if (next?.is_active === false) {
              await supabase.auth.signOut();
              window.location.href = "/login?deactivated=1";
            }
          }
        )
        .subscribe();
    } catch (err) {
      // Eine gestoerte Echtzeitverbindung darf die Anmeldung nicht verhindern.
      console.warn("Echtzeitverbindung zum Profil nicht möglich:", err);
    }
    return () => {
      if (channel) supabase.removeChannel(channel);
    };
  }, [userId]);

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    // Was für dieses Konto geladen war, darf der nächste am selben Gerät
    // nicht sehen – viele Abfragen tragen die Kennung des Kontos nicht im
    // Schlüssel und blieben sonst bis zu zwei Minuten stehen.
    queryClient.clear();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        loading,
        roles,
        roleLabels,
        isMember,
        permissions,
        permissionsLoaded,
        hasPermission,
        signIn,
        signOut,
        impersonatingRole,
        startImpersonation,
        stopImpersonation,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const ctx = useContext(AuthContext);
  if (ctx === undefined) throw new Error("useAuth must be inside AuthProvider");
  return ctx;
};
