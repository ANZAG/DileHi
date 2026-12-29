// Hilfen rund um Konten und Aufrufer der Edge Functions.

import type { SupabaseClient, User } from "./datenbank.ts";
import { seitenAdresse } from "./mail.ts";

const PRO_SEITE = 1000;

/**
 * Geht alle Konten durch.
 *
 * `auth.admin.listUsers()` liefert ohne Angaben nur die ersten 50. Die
 * Obergrenze von 20 Seiten ist nur die Reissleine gegen eine Endlosschleife.
 */
export async function* alleKonten(admin: SupabaseClient): AsyncGenerator<User> {
  for (let seite = 1; seite <= 20; seite++) {
    const { data, error } = await admin.auth.admin.listUsers({ page: seite, perPage: PRO_SEITE });
    if (error) throw error;
    const konten = data?.users ?? [];
    yield* konten;
    if (konten.length < PRO_SEITE) return;
  }
}

/** Findet ein Konto an seiner E-Mail-Adresse, ohne Rücksicht auf Gross- und Kleinschreibung. */
export async function kontoZurAdresse(admin: SupabaseClient, email: string): Promise<User | null> {
  const gesucht = email.trim().toLowerCase();
  if (!gesucht) return null;
  for await (const konto of alleKonten(admin)) {
    if (konto.email?.toLowerCase() === gesucht) return konto;
  }
  return null;
}

/**
 * Erzeugt den Link, über den jemand sein Passwort festlegt.
 *
 * @param art `invite` legt das Konto an, `recovery` gilt für ein bestehendes.
 * @param seite Web-Adresse für den Link, wenn nicht die hinterlegte gelten soll.
 */
export async function passwortLink(
  admin: SupabaseClient,
  art: "invite" | "recovery",
  email: string,
  { name, seite }: { name?: string; seite?: string } = {},
): Promise<{ link: string; userId: string }> {
  const ziel = `${seite ?? await seitenAdresse()}/passwort-zuruecksetzen`;
  const { data, error } = await admin.auth.admin.generateLink(
    art === "invite"
      ? { type: art, email, options: { data: { display_name: name || email.split("@")[0] }, redirectTo: ziel } }
      : { type: art, email, options: { redirectTo: ziel } },
  );
  if (error) throw error;
  return { link: `${ziel}?token_hash=${data.properties.hashed_token}&type=${art}`, userId: data.user.id };
}

/** Heute als YYYY-MM-DD in deutscher Zeit – nicht in UTC, wo es bis 2 Uhr noch gestern ist. */
export function heuteInDeutschland(jetzt = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(jetzt);
}

/**
 * Bremst Funktionen, die ohne Anmeldung aufrufbar sind (Kontakt, „Passwort
 * vergessen"): höchstens `hoechstens` Anfragen je `fenster` und Absender.
 *
 * Gezählt wird in der Datenbank (public.anfrage_erlaubt). Geht die Abfrage
 * selbst schief, wird durchgelassen – lieber eine Anfrage zu viel als ein
 * Kontaktformular, das niemanden mehr erreicht.
 */
export async function anfrageErlaubt(
  admin: SupabaseClient,
  art: string,
  absender: string,
  hoechstens: number,
  fenster = "1 hour",
): Promise<boolean> {
  const { data, error } = await admin.rpc("anfrage_erlaubt", {
    _art: art, _hoechstens: hoechstens, _fenster: fenster, _absender: absender,
  });
  if (error) {
    console.error("anfrage_erlaubt:", error.message);
    return true;
  }
  return data !== false;
}

/** Die Adresse des Aufrufers, wie der Vorschaltrechner sie mitgibt. */
export function absenderAdresse(req: Request): string {
  return (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unbekannt";
}
