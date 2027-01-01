import { useState, type CSSProperties } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Minus, Plus } from "lucide-react";
import { ladeZahlungen, mitgliedSchluessel, storniereZahlung, trageZahlungEin, type Beitragszahler } from "@/daten/mitglieder";
import { useToast } from "@/hooks/use-toast";
import { heuteIso } from "@/lib/datum";
import { nachMuster } from "@/lib/datumsmuster";
import { aufCent, euroKurz } from "@/lib/geld";
import { Zahlungsverlauf, type NeueZahlung } from "@/neu/components/kasse/Zahlungsverlauf";
import { useNamen } from "@/neu/components/Themen";

const RATEN: Record<string, { zahl: number; name: string }> = {
  halbjaehrlich: { zahl: 2, name: "Halbjährlich" }, vierteljaehrlich: { zahl: 4, name: "Vierteljährlich" }, monatlich: { zahl: 12, name: "Monatlich" },
};

const nameVon = (m: Beitragszahler) => (m.first_name && m.last_name ? `${m.first_name} ${m.last_name}` : m.display_name);

/**
 * Offene und bezahlte Beiträge eines Jahres; jede Zahlung steht einzeln mit Datum dahinter.
 *
 * @param satzVon Der Jahressatz eines Mitglieds, `null` ohne festgelegten Satz.
 */
export function Kassenbuch({ jahr, mitglieder, satzVon, kacheln }: {
  jahr: number; mitglieder: Beitragszahler[]; kacheln: boolean; satzVon: (m: Beitragszahler) => number | null;
}) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const namen = useNamen();
  const [offen, setOffen] = useState<string | null>(null);
  const { data: zahlungen } = useQuery({ queryKey: mitgliedSchluessel.zahlungenImJahr(jahr), queryFn: () => ladeZahlungen({ jahr }) });

  const buche = useMutation({
    mutationFn: ({ m, neu, storno }: { m: Beitragszahler; neu?: NeueZahlung; storno?: string }) =>
      neu ? trageZahlungEin({ userId: m.id, jahr, ...neu }) : storniereZahlung(storno!),
    onSuccess: (_, { m, neu, storno }) => {
      toast({ variant: "erfolg", title: storno ? "Zahlung storniert" : "Zahlung eingetragen", description: neu && `${nameVon(m)}: ${euroKurz(neu.betrag)} für ${jahr}` });
      return Promise.all([mitgliedSchluessel.zahlungen(), mitgliedSchluessel.beitraege(String(jahr)), mitgliedSchluessel.meineBeitraege(m.id)]
        .map((queryKey) => qc.invalidateQueries({ queryKey })));
    },
    meta: { fehler: "Nicht gespeichert" },
  });

  if (!zahlungen) return null;

  const reihen = mitglieder.map((m) => {
    const alle = zahlungen.filter((z) => z.user_id === m.id), gueltig = alle.filter((z) => !z.voided_at);
    const satz = satzVon(m), gezahlt = aufCent(gueltig.reduce((summe, z) => summe + Number(z.amount), 0));
    const rest = satz === null ? null : aufCent(Math.max(0, satz - gezahlt));
    return { m, alle, gueltig, satz, gezahlt, rest, voll: rest === 0 };
  }).sort((a, b) => nameVon(a.m).localeCompare(nameVon(b.m), "de"));

  const zeile = ({ m, alle, gueltig, satz, gezahlt, rest, voll }: (typeof reihen)[number]) => {
    const auf = offen === m.id, raten = RATEN[m.contribution_interval ?? ""];
    const rate = Math.min(rest ?? 0, aufCent((satz ?? 0) / (raten?.zahl ?? 1)));
    const text = voll ? gueltig.map((z) => nachMuster(z.paid_at, "d. M. yyyy")).join(" und ") || (satz === 0 && "Kein Beitrag")
      : gezahlt > 0 ? (satz === null ? `${euroKurz(gezahlt)} bezahlt` : `${euroKurz(gezahlt)} von ${euroKurz(satz)} bezahlt`) : raten?.name;
    return (
      <div key={m.id} className={`beitrag${auf ? " offen" : ""}`}>
        <button type="button" className="was" aria-expanded={auf} onClick={() => setOffen(auf ? null : m.id)}>
          {auf ? <Minus size={20} aria-hidden /> : <Plus size={20} aria-hidden />}
          <span><b>{nameVon(m)}</b>{text && <small>{text}</small>}
            {gezahlt > 0 && !voll && satz !== null && <i className="stand" style={{ "--teil": `${(100 * gezahlt) / satz}%` } as CSSProperties} />}
          </span>
        </button>
        {voll ? <span className="betrag">{euroKurz(gezahlt)}</span>
          : rate > 0 && (
            <button type="button" className="tipp" disabled={buche.isPending} aria-label={`${euroKurz(rate)} von ${nameVon(m)} heute erhalten`}
              onClick={() => buche.mutate({ m, neu: { betrag: rate, eingang: heuteIso(), notiz: "" } })}>
              <Check aria-hidden strokeWidth={2} />{euroKurz(rate)} erhalten
            </button>
          )}
        {auf && (
          <Zahlungsverlauf key={gezahlt} wer={nameVon(m)} jahr={jahr} rest={rest} zahlungen={alle} laeuft={buche.isPending}
            name={(id) => (id && namen[id]) || "Unbekannt"}
            onNeu={(neu) => buche.mutate({ m, neu })} onStorno={(storno) => buche.mutate({ m, storno })} />
        )}
      </div>
    );
  };

  const offene = reihen.filter((r) => !r.voll), bezahlte = reihen.filter((r) => r.voll);
  const aussen = aufCent(offene.reduce((summe, r) => summe + (r.rest ?? 0), 0));
  return (
    <>
      {([["Offen", offene, aussen], ["Bezahlt", bezahlte, 0]] as const).map(([titel, hier, summe]) => hier.length > 0 && (
        <section key={titel} className="kasse">
          <h2>{titel} <small>{hier.length}{summe > 0 && `, zusammen ${euroKurz(summe)}`}</small></h2>
          <div className={kacheln ? "raster" : ""}>{hier.map(zeile)}</div>
        </section>
      ))}
    </>
  );
}
