import { useQuery } from "@tanstack/react-query";
import { ladeBeitragssaetze, ladeEintritt, ladeMeineBeitraege, ladeZahlungen, mitgliedSchluessel } from "@/daten/mitglieder";
import { useAuth } from "@/hooks/useAuth";
import { nachMuster } from "@/lib/datumsmuster";
import { aufCent, euroKurz } from "@/lib/geld";
import { Bankverbindung } from "@/neu/components/kasse/Bankverbindung";
import { beitragsjahre, satzFuer } from "@/neu/components/kasse/beitragssatz";

/** Der eigene Beitrag: je Jahr eine Kachel mit Betrag und Stand, darunter das Konto zum Überweisen. */
export function MeinBeitrag() {
  const { user } = useAuth();
  const id = user?.id;
  const { data: beitraege } = useQuery({ queryKey: mitgliedSchluessel.meineBeitraege(id), queryFn: () => ladeMeineBeitraege(id!), enabled: !!id });
  const { data: zahlungen } = useQuery({ queryKey: mitgliedSchluessel.zahlungenVon(id), queryFn: () => ladeZahlungen({ userId: id! }), enabled: !!id });
  const { data: profil } = useQuery({ queryKey: mitgliedSchluessel.eintritt(id), queryFn: () => ladeEintritt(id!), enabled: !!id });
  const { data: saetze } = useQuery({ queryKey: mitgliedSchluessel.beitragssaetze(), queryFn: ladeBeitragssaetze });
  // Erst wenn alles da ist: Sonst stünde kurz ein bezahltes Jahr als offen da.
  if (!beitraege || !zahlungen || !saetze || profil === undefined) return null;

  const eintritt = Number(profil?.entry_date?.slice(0, 4) ?? 0);
  const jahre = beitragsjahre().filter((jahr) => jahr >= eintritt).map((jahr) => {
    const satz = satzFuer(saetze, jahr, profil?.membership_type);
    const gueltig = zahlungen.filter((z) => z.year === jahr && !z.voided_at);
    const gezahlt = aufCent(gueltig.reduce((summe, z) => summe + Number(z.amount), 0));
    const bezahlt = beitraege.find((b) => b.year === jahr)?.status === "bezahlt" || (gezahlt > 0 && gezahlt >= (satz ?? 0));
    const rest = bezahlt ? 0 : aufCent(Math.max(0, (satz ?? 0) - gezahlt));
    const einzeln = gueltig.map((z) => `${euroKurz(Number(z.amount))} am ${nachMuster(z.paid_at, "d.\u00a0M.\u00a0yyyy")}`).join(", ");
    const text = rest > 0 ? (einzeln ? `Noch offen. Bezahlt: ${einzeln}` : "Noch zu zahlen")
      : gueltig.length === 1 ? `Bezahlt am ${nachMuster(gueltig[0].paid_at, "d.\u00a0M.\u00a0yyyy")}`
        : einzeln ? `Bezahlt: ${einzeln}`
          : bezahlt ? "Bezahlt"
            : satz === null ? "Der Beitrag steht noch nicht fest" : "Kein Beitrag";
    return { jahr, rest, text, betrag: rest > 0 ? rest : gezahlt || (bezahlt ? satz : null) };
  });
  const offene = jahre.filter((j) => j.rest > 0);

  return (
    <>
      <ul className="jahre">
        {jahre.map((j) => (
          <li key={j.jahr} className={j.rest > 0 ? "offen" : ""}>
            <small>{j.jahr}</small>
            <b>{j.betrag === null ? "–" : euroKurz(j.betrag)}</b>
            <span>{j.text}</span>
          </li>
        ))}
      </ul>
      <Bankverbindung betrag={aufCent(offene.reduce((summe, j) => summe + j.rest, 0)) || undefined} jahr={offene[0]?.jahr} />
    </>
  );
}
