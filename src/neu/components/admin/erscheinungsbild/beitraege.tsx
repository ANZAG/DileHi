import { useQuery } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import Beitragsstufen from "@/neu/components/beitraege/Beitragsstufen";
import { Feld as Beschriftung } from "@/components/ui/feld";
import { ladeBeitragssaetze, mitgliedSchluessel } from "@/daten/mitglieder";
import { Abschnitt, Feld } from "@/neu/components/admin/erscheinungsbild/teile";
import type { Erscheinungsbild } from "@/components/admin/erscheinungsbild/useErscheinungsbild";

const MODELLE = {
  fest: ["Fester Beitrag", "Je Mitgliedsart ein fester Jahresbetrag, etwa regulär, ermäßigt oder Familie."],
  umlage: ["Anteil an den Unkosten", "Kein Betrag im Voraus. Die Höhe steht nach der Abrechnung des Jahres fest."],
  keiner: ["Kein Beitrag", "Im Antrag stehen weder Betrag noch Zahlungsweise. Den Bereich selbst schaltest du unter „Module“ ab."],
} as const;

/** Beitragseinstellungen: oben die Stufen, darunter die drei Angaben, die man selten ändert. */
export function Beitraege({ e }: { e: Erscheinungsbild }) {
  const { hasPermission, woerter, entwurf, setze } = e;
  const { data: saetze = [] } = useQuery({ queryKey: mitgliedSchluessel.beitragssaetze(), queryFn: ladeBeitragssaetze });
  const modell = entwurf.contribution_model as keyof typeof MODELLE;
  const jahre = entwurf.contribution_retention_years ?? 5;
  return (
    <>
      {hasPermission("contributions.manage") && modell === "fest" && (
        <section className="stufenblock">
          <p className="erklaert">Diese Stufen stehen im Aufnahmeantrag zur Auswahl. Den Betrag je Jahr trägst du unter „Kasse“ ein.</p>
          <Beitragsstufen saetze={saetze} />
        </section>
      )}
      <div className="aufklapperliste einstellungen">
        <Abschnitt titel="Beitragsmodell" stand={MODELLE[modell]?.[0]}>
          <div className="wahlkarten" role="radiogroup" aria-label="Beitragsmodell">
            {Object.entries(MODELLE).map(([k, [name, text]]) => (
              <label key={k}>
                <input type="radio" name="modell" checked={modell === k} onChange={() => setze({ contribution_model: k })} />
                <span><b>{name}</b><small>{text}</small></span>
              </label>
            ))}
          </div>
        </Abschnitt>
        <Abschnitt titel="Bankverbindung" stand={entwurf.bank_iban ? `${entwurf.bank_recipient ?? ""}, ${entwurf.bank_iban}` : "Noch nicht eingetragen"}
          hinweis="Mitglieder sehen sie bei ihrem Beitrag. Lastschriften gibt es nicht, Bankdaten von Mitgliedern werden nirgends erhoben.">
          <div className="angabe-felder">
            <Feld label="Empfänger" wert={entwurf.bank_recipient ?? ""} setze={(v) => setze({ bank_recipient: v })} />
            <div className="iban">
              <Feld label="IBAN" wert={entwurf.bank_iban ?? ""} setze={(v) => setze({ bank_iban: v })} />
              <Feld label="BIC (freiwillig)" wert={entwurf.bank_bic ?? ""} setze={(v) => setze({ bank_bic: v })} />
            </div>
          </div>
        </Abschnitt>
        <Abschnitt titel="Unterlagen aufbewahren" stand={`${jahre} ${jahre === 1 ? "Jahr" : "Jahre"}`}
          hinweis={`So lange bleibt eine ausgelaufene Beitragsstufe erhalten. Üblich sind für Beitragsunterlagen meist zehn Jahre; welche Frist für euch gilt, klärt ${woerter.leitungsgruppe}. Die Angabe muss zur Datenschutzerklärung passen.`}>
          <div className="jahre">
            <Beschriftung label="Jahre">
              <Input type="number" min={1} max={30} value={jahre}
                onChange={(ev) => setze({ contribution_retention_years: Math.min(30, Math.max(1, Number(ev.target.value) || 1)) })} />
            </Beschriftung>
          </div>
        </Abschnitt>
      </div>
    </>
  );
}
