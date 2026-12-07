import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import DateiablageWahl from "../DateiablageWahl";
import MailAnleitung from "../MailAnleitung";
import { Feld as Beschriftung } from "@/components/ui/feld";
import { Abschnitt, Feld, Probeversand } from "./teile";
import { type Erscheinungsbild } from "./typen";

/** Der Weg, über den die Seite E-Mails verschickt. */
export function Mailversand({ e }: { e: Erscheinungsbild }) {
  const { entwurf, setze, ungespeichert } = e;
  return (
    <Abschnitt
      titel="E-Mail-Versand"
      hinweis={`Über diesen Weg gehen Einladungen, Links zum neuen Passwort, Antworten auf Kontaktanfragen und die Abendzusammenfassung raus. Solange er nicht eingerichtet ist, zeigt die Mitgliederverwaltung bei jeder Einladung einen Link, den du selbst weitergibst.`}
    >
      <div className="grid sm:grid-cols-2 gap-3">
        <div>
          <Beschriftung label="Versandweg" labelClassName="text-sm">
            <Select value={entwurf.mail_transport} onValueChange={(v) => setze({ mail_transport: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="microsoft_graph">Microsoft 365</SelectItem>
                <SelectItem value="smtp">Anderer Mailanbieter (SMTP)</SelectItem>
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
  );
}

/** Wo hochgeladene Dateien liegen; nur für die Technik. */
export function Dateiablage({ e }: { e: Erscheinungsbild }) {
  const { hasPermission, entwurf, setze } = e;
  if (!hasPermission("system.integrations")) return null;
  return (
    <Abschnitt
      titel="Dateiablage"
      hinweis="Wo hochgeladene Dateien der Quellensammlung liegen. Titel, Epoche und wer sie sehen darf, verwaltet ihr in jedem Fall hier."
    >
      <DateiablageWahl
        storage={entwurf.file_storage}
        siteUrl={entwurf.sharepoint_site_url ?? ""}
        setze={setze}
      />
    </Abschnitt>
  );
}
