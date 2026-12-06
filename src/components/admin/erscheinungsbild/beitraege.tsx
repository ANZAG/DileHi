import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import Beitragsstufen from "@/components/beitraege/Beitragsstufen";
import { Feld as Beschriftung } from "@/components/ui/feld";
import { Abschnitt, Feld } from "./teile";
import { type Erscheinungsbild } from "./typen";

/** Wie Beiträge erhoben werden und welche Stufen es gibt. */

export function Beitraege({ e }: { e: Erscheinungsbild }) {
  const { hasPermission, woerter, entwurf, setze } = e;
  return (
    <>
      {/* ── Beiträge ─────────────────────────────────────────────────────── */}
      <Abschnitt
        titel="Beiträge"
        hinweis="Bestimmt, was im Aufnahmeantrag zum Beitrag steht und ob dort überhaupt etwas steht."
      >
        <div className="max-w-md">
          <Beschriftung label="Wie wird der Beitrag erhoben?" labelClassName="text-sm">
            <Select
              value={entwurf.contribution_model}
              onValueChange={(v) => setze({ contribution_model: v })}
            >
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="fest">Fester Beitragssatz</SelectItem>
                <SelectItem value="umlage">Anteil an den Unkosten des Jahres</SelectItem>
                <SelectItem value="keiner">Kein Beitrag</SelectItem>
              </SelectContent>
            </Select>
          </Beschriftung>
          <p className="text-xs text-muted-foreground mt-2">
            {entwurf.contribution_model === "fest" &&
              "Je Mitgliedsart ein Betrag pro Jahr, etwa regulär, Student oder Rentner. Die Stufen stehen daneben, die Beträge je Jahr im Bereich Beiträge."}
            {entwurf.contribution_model === "umlage" &&
              "Kein Betrag im Voraus. Die Mitglieder verpflichten sich, sich anteilig an den Unkosten zu beteiligen; die Höhe steht erst nach der Abrechnung fest."}
            {entwurf.contribution_model === "keiner" &&
              "Im Antrag steht kein Betrag und kein Zahlungsrhythmus. Wer den Bereich Beiträge gar nicht braucht, schaltet zusätzlich das Modul ab."}
          </p>
          <p className="text-xs text-muted-foreground mt-2">
            Der zugehörige Satz in der Erklärung des Aufnahmeantrags steht unter
            Textvorlagen → Aufnahmeantrag.
          </p>
        </div>

        {/* Die Bankverbindung stand bis eben als eigener Abschnitt weit
            darunter. Sie gehoert hierher: Sie taucht an genau zwei Stellen auf,
            im Beitragsbereich und auf dem Aufnahmeantrag. */}
        <div className="pt-5 mt-5 border-t">
          <h4 className="text-sm font-medium mb-1">Bankverbindung</h4>
          <p className="text-sm text-muted-foreground mb-3">
            Steht im Beitragsbereich, damit Mitglieder wissen, wohin sie überweisen.
            Ohne IBAN erscheint der Kasten dort gar nicht.
          </p>

        <div className="grid sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2">
            <Feld
              label="Empfänger"
              wert={entwurf.bank_recipient ?? ""}
              setze={(v) => setze({ bank_recipient: v })}
            />
          </div>
          <Feld label="IBAN" wert={entwurf.bank_iban ?? ""} setze={(v) => setze({ bank_iban: v })} />
          <Feld label="BIC (optional)" wert={entwurf.bank_bic ?? ""} setze={(v) => setze({ bank_bic: v })} />
        </div>
        <p className="text-xs text-muted-foreground mt-2">
          Ein Lastschrifteinzug findet nicht statt. Bankdaten von Mitgliedern
          werden nirgends erhoben.
        </p>
        </div>

        <div className="max-w-md mt-6">
          <Label htmlFor="aufbewahrung" className="text-sm">
            Beitragsunterlagen aufbewahren
          </Label>
          <div className="flex items-center gap-2 mt-1.5">
            <Input
              id="aufbewahrung"
              type="number"
              min={1}
              max={30}
              className="w-24"
              value={entwurf.contribution_retention_years ?? 5}
              onChange={(e) =>
                setze({ contribution_retention_years: Math.min(30, Math.max(1, Number(e.target.value) || 1)) })
              }
            />
            <span className="text-sm text-muted-foreground">Jahre</span>
          </div>
          <p className="text-xs text-muted-foreground mt-2">
            Bestimmt, ab wann eine ausgelaufene Beitragsstufe endgültig gelöscht
            werden darf. Steuerlich sind für Unterlagen der Beitragsverwaltung
            meist zehn Jahre üblich; welche Frist für euch gilt, klärt
            {" "}{woerter.leitungsgruppe}. Achtet darauf, dass die Angabe zur
            Datenschutzerklärung passt.
          </p>
        </div>
      </Abschnitt>

      {hasPermission("contributions.manage") && (
        <Abschnitt
          titel="Beitragsstufen"
          hinweis="Wer wie viel zahlt: regulär, ermässigt, Familie. Die Stufen stehen im Aufnahmeantrag zur Auswahl; die Beträge je Jahr trägt die Kasse im Bereich Beiträge ein."
        >
          <Beitragsstufen />
        </Abschnitt>
      )}
    </>
  );
}
