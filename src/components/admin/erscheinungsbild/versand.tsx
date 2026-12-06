import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import DateiablageWahl from "../DateiablageWahl";
import MailAnleitung from "../MailAnleitung";
import { Feld as Beschriftung } from "@/components/ui/feld";
import { Abschnitt, Feld, Probeversand } from "./teile";
import { type Erscheinungsbild } from "./typen";

/** E-Mail-Versand und Dateiablage. */

export function Versand({ e }: { e: Erscheinungsbild }) {
  const { hasPermission, entwurf, setze, ungespeichert } = e;
  return (
    <>
      {/* ── E-Mail ───────────────────────────────────────────────────────── */}
      <Abschnitt
        titel="E-Mail-Versand"
        hinweis={`Einladungen, Passwort-Zurücksetzen, Kontaktanfragen und die Abendzusammenfassung gehen über diesen Weg. Solange er nicht steht, legt die Mitgliederverwaltung bei jeder Einladung den Link zum Weitergeben hin — niemand bleibt deshalb ohne Zugang. Was sonst noch fehlt, sagt die Kachel „Einrichtung".`}
      >
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <Beschriftung label="Versandweg" labelClassName="text-sm">
              <Select value={entwurf.mail_transport} onValueChange={(v) => setze({ mail_transport: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="microsoft_graph">Microsoft 365 (Graph)</SelectItem>
                  <SelectItem value="smtp">SMTP (normaler Mailserver)</SelectItem>
                </SelectContent>
              </Select>
            </Beschriftung>
          </div>
          <div className="sm:col-span-2">
            <MailAnleitung weg={entwurf.mail_transport} />
          </div>
          <Feld label="Absenderadresse" wert={entwurf.mail_from_address ?? ""} setze={(v) => setze({ mail_from_address: v })} />
          <Feld label="Absendername" wert={entwurf.mail_from_name ?? ""} setze={(v) => setze({ mail_from_name: v })} />
          <Feld label="Antwort an" wert={entwurf.mail_reply_to ?? ""} setze={(v) => setze({ mail_reply_to: v })} />
          <div className="sm:col-span-2">
            <Probeversand ungespeichert={ungespeichert} />
          </div>
        </div>
      </Abschnitt>

      {hasPermission("system.integrations") && (
        <Abschnitt
          titel="Dateiablage"
          hinweis="Wohin die Dateien der Quellensammlung gehen. Titel, Epoche und wer was sehen darf, bleiben immer in DING; nur die Datei selbst liegt woanders."
        >
          <DateiablageWahl
            storage={entwurf.file_storage}
            siteUrl={entwurf.sharepoint_site_url ?? ""}
            setze={setze}
          />
        </Abschnitt>
      )}
    </>
  );
}
