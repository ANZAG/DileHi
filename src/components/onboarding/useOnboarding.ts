import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { useModule } from "@/hooks/useModule";
import {
  einfuehrungSchluessel, ladeAktiveSchritte, ladeErledigteAufgaben, ladeMerkzettel, merkeGesehen,
} from "@/daten/einfuehrung";
import { moduleOn } from "@/lib/module";

/**
 * Die Einführung im Mitgliederbereich.
 *
 * Der Rundgang (`start`) zeigt einmal die Startseite: was liegt wo. Die
 * Bereichstouren erklären, wie man in einem Bereich arbeitet. Beides steht in
 * `onboarding_steps`, unterschieden durch die Spalte `tour`.
 *
 * Wer was sieht, regeln `permission` und `module` an jedem Schritt, keine
 * Rollenabfrage: Wer einer eigenen Rolle das passende Recht gibt, bekommt den
 * Schritt.
 *
 * Gemerkt wird in `user_tours`, nicht im Browser, damit ein Gerätewechsel die
 * Einführung weder zurückholt noch verliert:
 *
 *   <key>              Diesen Schritt hat die Person gesehen.
 *   aufgabe:<key>      Diese Aufgabe betrifft sie nicht.
 *   streifen:<tour>    Das Angebot „Neu hier?“ in diesem Bereich ist weg,
 *                      ebenso mit der Kennung eines Anlasses statt der Tour.
 */

export interface Schritt {
  key: string;
  tour: string;
  icon: string;
  title: string;
  text: string;
  tip: string | null;
  route: string | null;
  /** Das Element mit data-tour="<anchor>" wird hervorgehoben. */
  anchor: string | null;
  permission: string | null;
  module: string | null;
  /** Gesetzt = echte Aufgabe, die sich selbst abhakt. */
  task: string | null;
  sort_order: number;
  is_active: boolean;
}

export interface Aufgabe extends Schritt {
  fertig: boolean;
}


export function useOnboarding() {
  const { user, permissions, permissionsLoaded, hasPermission } = useAuth();
  const { data: module } = useModule();
  const queryClient = useQueryClient();

  const schritteQuery = useQuery({
    queryKey: einfuehrungSchluessel.aktiveSchritte(),
    queryFn: (): Promise<Schritt[]> => ladeAktiveSchritte(),
    enabled: !!user,
    staleTime: 10 * 60 * 1000,
  });

  const erledigtQuery = useQuery({
    queryKey: einfuehrungSchluessel.erledigt(user?.id),
    queryFn: ladeErledigteAufgaben,
    enabled: !!user,
    // Kurz, damit ein gerade ausgefülltes Profil beim nächsten Blick abgehakt
    // ist und nicht erst nach dem Neuladen.
    staleTime: 30 * 1000,
  });

  const merkzettelQuery = useQuery({
    queryKey: einfuehrungSchluessel.merkzettel(user?.id),
    queryFn: (): Promise<string[]> => (user ? ladeMerkzettel(user.id) : Promise.resolve([])),
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
  });

  /** Alles, was für diese Person gilt – über alle Touren. */
  const gueltig = useMemo(
    () =>
      (schritteQuery.data ?? []).filter(
        (s) =>
          (!s.permission || hasPermission(s.permission)) && (!s.module || moduleOn(module, s.module))
      ),
    // permissions statt hasPermission: Die Funktion ist bei jedem Aufbau neu,
    // die Liste dahinter nicht.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [schritteQuery.data, permissions, module]
  );

  const erledigt = useMemo(() => new Set(erledigtQuery.data ?? []), [erledigtQuery.data]);
  const merkzettel = useMemo(() => new Set(merkzettelQuery.data ?? []), [merkzettelQuery.data]);

  const bereit =
    !!user && permissionsLoaded && !!module &&
    schritteQuery.isSuccess && erledigtQuery.isSuccess && merkzettelQuery.isSuccess;

  /** Die Schritte einer Tour, in Reihenfolge. */
  const schritteFuer = useCallback(
    (tour: string) => gueltig.filter((s) => s.tour === tour && !s.task),
    [gueltig]
  );

  /**
   * Bietet sich diese Tour gerade an?
   *
   * Nur, wenn es überhaupt etwas zu zeigen gibt, noch kein Schritt gesehen
   * wurde und das Angebot nicht schon weggeklickt ist. Mit einem Anlass zählt
   * nur, ob dieses eine Angebot schon weg ist.
   */
  const streifenOffen = useCallback(
    (tour: string, anlass?: string) => {
      if (!bereit) return false;
      if (merkzettel.has(`streifen:${anlass ?? tour}`)) return false;
      const schritte = schritteFuer(tour);
      if (schritte.length === 0) return false;
      return !!anlass || !schritte.some((s) => merkzettel.has(s.key));
    },
    [bereit, merkzettel, schritteFuer]
  );

  /** Die Aufgaben im Profil, mit ihrem Stand. */
  const aufgaben: Aufgabe[] = useMemo(
    () =>
      gueltig
        .filter((s) => !!s.task)
        .filter((s) => !merkzettel.has(`aufgabe:${s.key}`))
        .map((s) => ({ ...s, fertig: erledigt.has(s.task!) })),
    [gueltig, erledigt, merkzettel]
  );

  const merken = useCallback(
    async (keys: string[]) => {
      if (!user || keys.length === 0) return;
      // Lässt sich das nicht merken, erscheint der Hinweis beim nächsten Mal
      // noch einmal – das ist kein Grund, die Seite mit einem Fehler zu stören.
      await merkeGesehen(user.id, keys).catch((err) => console.warn("Einführung: Merken fehlgeschlagen:", err));
      queryClient.invalidateQueries({ queryKey: einfuehrungSchluessel.merkzettel(user.id) });
    },
    [user, queryClient]
  );

  return {
    bereit,
    schritteFuer,
    streifenOffen,
    /** Das Angebot in diesem Bereich nicht mehr zeigen. */
    streifenSchliessen: (tour: string) => merken([`streifen:${tour}`]),
    aufgaben,
    progress: {
      fertig: aufgaben.filter((a) => a.fertig).length,
      gesamt: aufgaben.length,
    },
    merken,
    /** Diese Aufgabe betrifft mich nicht. */
    ausblenden: (key: string) => merken([`aufgabe:${key}`]),
  };
}

/** Eine Tour öffnen, wahlweise bei einem bestimmten Schritt. */
export function fuehrungStarten(tour: string, key?: string) {
  window.dispatchEvent(new CustomEvent("start-onboarding", { detail: { tour, key } }));
}
