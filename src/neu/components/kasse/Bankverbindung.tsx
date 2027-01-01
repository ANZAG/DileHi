import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { useQuery } from "@tanstack/react-query";
import { Check, Copy } from "lucide-react";
import { ladeVereinskonto, mitgliedSchluessel } from "@/daten/mitglieder";
import { useKopieren } from "@/hooks/useKopieren";
import { betragMitPunkt } from "@/lib/geld";

/** Inhalt des Überweisungscodes nach dem Standard des European Payments Council; jede Banking-App liest ihn. */
const ueberweisung = (name: string, iban: string, bic: string, betrag: number, zweck: string) =>
  ["BCD", "002", "1", "SCT", bic, name.slice(0, 70), iban.replace(/\s/g, ""), `EUR${betragMitPunkt(betrag)}`, "", "", zweck].join("\n");

/**
 * Das Konto des Vereins zum Kopieren. Ohne hinterlegte IBAN erscheint nichts:
 * Eine falsche Nummer ist schlimmer als keine.
 *
 * @param betrag Mit offenem Betrag steht ein Code für die Banking-App daneben.
 * @param jahr   Das Beitragsjahr für den Verwendungszweck.
 */
export function Bankverbindung({ betrag, jahr }: { betrag?: number; jahr?: number }) {
  const { data: konto } = useQuery({ queryKey: mitgliedSchluessel.vereinskonto(), queryFn: ladeVereinskonto, staleTime: 60 * 60 * 1000 });
  const { kopiert, kopiere } = useKopieren();
  const [code, setCode] = useState("");
  const empfaenger = konto?.bank_recipient || konto?.org_name || "", iban = konto?.bank_iban ?? "", bic = konto?.bank_bic ?? "";

  useEffect(() => {
    let aktuell = true;
    setCode("");
    if (betrag && iban) {
      QRCode.toDataURL(ueberweisung(empfaenger, iban, bic, betrag, `Mitgliedsbeitrag ${jahr ?? ""}`.trim()), { margin: 0, width: 288, errorCorrectionLevel: "M" })
        .then((bild) => { if (aktuell) setCode(bild); }, () => undefined);
    }
    return () => { aktuell = false; };
  }, [betrag, jahr, empfaenger, iban, bic]);

  if (!iban) return null;
  return (
    <section className="konto" aria-label="Bankverbindung">
      <h2>Unser Konto</h2>
      <div>
        <dl>
          {([["Empfänger", empfaenger], ["IBAN", iban], ["BIC", bic]] as const).filter(([, wert]) => wert).map(([was, wert]) => (
            <div key={was}>
              <dt>{was}</dt><dd>{wert}</dd>
              <button type="button" className="rund" data-name={kopiert === wert ? "Kopiert" : "Kopieren"} aria-label={`${was} kopieren`} onClick={() => void kopiere(wert)}>
                {kopiert === wert ? <Check aria-hidden strokeWidth={2} /> : <Copy aria-hidden strokeWidth={1.7} />}
              </button>
            </div>
          ))}
        </dl>
        {code && <figure><img src={code} alt="Überweisungscode für die Banking-App" width={144} height={144} /><figcaption>Mit der Banking-App abfotografieren</figcaption></figure>}
      </div>
    </section>
  );
}
