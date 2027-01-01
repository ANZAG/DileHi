import { dienstzugang } from "../_shared/datenbank.ts";
import { Abweisung, bediene, fehlertext, json } from "../_shared/http.ts";
import { alleKonten } from "../_shared/konto.ts";
import { mitMailversand, seitenAdresse } from "../_shared/mail.ts";
import { escapeHtml } from "../_shared/text.ts";
import { baueMail } from "../_shared/vorlagen.ts";
import { geheimnisStimmt } from "../_shared/zugang.ts";

/**
 * Tägliche Zusammenfassung ungelesener Benachrichtigungen für alle, die die
 * Seite nicht offen haben.
 *
 * Eine Sammelmail statt einer Mail je Ereignis: Zehn Einzelmails an einem
 * Abend führen dazu, dass Leute alles abbestellen.
 *
 * Aufgerufen von einer geplanten GitHub-Action, abgesichert mit einem
 * gemeinsamen Geheimnis, weil ein Zeitplandienst keine Sitzung hat.
 */

/** Legen Erinnerungen an, die in derselben Abendmail stehen sollen. */
const ERINNERUNGEN = ["certificate_reminders", "inventory_reminders", "club_deadline_reminders"];

interface DigestItem {
  title: string;
  body: string | null;
  link: string | null;
  created_at: string;
}

bediene("notify-digest", async (req) => {
  if (!geheimnisStimmt(req.headers.get("x-digest-secret"), Deno.env.get("DIGEST_SECRET"))) {
    throw new Abweisung("Nicht berechtigt", 401);
  }
  const admin = dienstzugang();

  for (const erinnerung of ERINNERUNGEN) {
    const { error } = await admin.rpc(erinnerung);
    // Scheitert eine, geht die Zusammenfassung trotzdem raus.
    if (error) console.error(`${erinnerung}:`, error.message);
  }

  // Hängt an diesem Lauf, weil er der einzige tägliche ist, den jede Installation hat.
  const { error: loeschfehler } = await admin.rpc("delete_expired_contact_messages");
  if (loeschfehler) console.error("delete_expired_contact_messages:", loeschfehler.message);

  const { data: digests, error } = await admin.rpc("pending_digests");
  if (error) throw error;

  const siteUrl = await seitenAdresse();
  const rows = (digests ?? []) as { user_id: string; display_name: string; items: DigestItem[] }[];

  // Die Adresse steht beim Konto, nicht im Profil.
  const adressen = new Map<string, string>();
  if (rows.length > 0) for await (const konto of alleKonten(admin)) if (konto.email) adressen.set(konto.id, konto.email);

  let sent = 0;
  const failed: string[] = [];

  // Eine Verbindung fuer alle Empfaenger (siehe mitMailversand).
  await mitMailversand(async (sende) => {
    for (const row of rows) {
      const email = adressen.get(row.user_id);
      if (!email) continue;

      const list = row.items
        .map(
          (i) => `
          <tr>
            <td style="padding: 10px 0; border-bottom: 1px solid #e7e5e4;">
              <p style="margin: 0; font-size: 14px; font-weight: 600; color: #292524;">${escapeHtml(i.title)}</p>
              ${i.body ? `<p style="margin: 2px 0 0; font-size: 13px; color: #57534e;">${escapeHtml(i.body)}</p>` : ""}
            </td>
          </tr>`
        )
        .join("");

      const count = row.items.length;
      const neuigkeiten = count === 1 ? "eine Neuigkeit" : `${count} Neuigkeiten`;
      const neuigkeitenGross = neuigkeiten.charAt(0).toUpperCase() + neuigkeiten.slice(1);
      const block = `<table cellpadding="0" cellspacing="0" border="0" width="100%">${list}</table>`;

      const { betreff, html } = await baueMail(
        "zusammenfassung",
        { name: row.display_name || "", neuigkeiten, neuigkeitenGross, anzahl: String(count) },
        { block, knopfZiel: `${siteUrl}/intern/forum` }
      );

      try {
        await sende(email, betreff, html);
        // Zeitstempel erst nach erfolgreichem Versand – sonst gehen Meldungen
        // verloren, wenn der Mailversand ausfällt.
        await admin.from("profiles").update({ digest_sent_at: new Date().toISOString() }).eq("id", row.user_id);
        sent++;
      } catch (err) {
        failed.push(`${row.user_id}: ${fehlertext(err)}`);
      }
    }
  });

  // Die Frist ist in der Datenschutzerklärung zugesagt: Bleibt das Löschen aus,
  // soll der Lauf sichtbar scheitern – aber erst, wenn die Mails draußen sind.
  if (loeschfehler) throw loeschfehler;

  return json({ empfaenger: rows.length, versendet: sent, fehler: failed });
});
