import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Plus, Trash2 } from "lucide-react";
import { auslagenSchluessel, ladeFreibetraege, ladePauschalzahlungen, legePauschalzahlungAn, loeschePauschalzahlung } from "@/daten/auslagen";
import { useMitgliederverzeichnis } from "@/daten/mitglieder";
import { Button } from "@/components/ui/button";
import { Feld } from "@/components/ui/feld";
import { Input } from "@/components/ui/input";
import { Rueckfrage } from "@/components/ui/rueckfrage";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { aufCent, euro, zahlAus } from "@/lib/geld";
import { FREIBETRAG_VORGABE, PAUSCHALE, pauschaleStand, type PauschalArt } from "@/lib/auslagen";
import { datumDe, heuteIso } from "@/lib/datum";

/** Das Verzeichnis aller Mitglieder, nach Namen sortiert; auch Ausgetretene haben Zahlungen bekommen. */
function useMitglieder() {
  const { data } = useMitgliederverzeichnis();
  return { data: useMemo(() => [...(data ?? [])].sort((a, b) => a.display_name.localeCompare(b.display_name, "de")), [data]) };
}

/** Ehrenamts- und Übungsleiterpauschalen: eintragen und sehen, wie viel vom Freibetrag verbraucht ist. */
export default function Pauschalen() {
  const qc = useQueryClient();
  const { data: mitglieder = [] } = useMitglieder();
  const [jahr, setJahr] = useState(new Date().getFullYear());
  const [loeschenId, setLoeschenId] = useState<string | null>(null);
  const [neu, setNeu] = useState<{ user_id: string; kind: PauschalArt; amount: string; paid_on: string; note: string } | null>(null);

  const { data: freibetrag = FREIBETRAG_VORGABE } = useQuery({
    queryKey: auslagenSchluessel.freibetraege(),
    queryFn: ladeFreibetraege,
  });

  const { data: zahlungen = [] } = useQuery({
    queryKey: auslagenSchluessel.pauschalen(),
    queryFn: ladePauschalzahlungen,
  });

  const eintragen = useMutation({
    mutationFn: () =>
      legePauschalzahlungAn({
        user_id: neu!.user_id,
        kind: neu!.kind,
        amount: aufCent(zahlAus(neu!.amount)),
        paid_on: neu!.paid_on,
        note: neu!.note.trim() || null,
      }),
    onSuccess: () => {
      setNeu(null);
      qc.invalidateQueries({ queryKey: auslagenSchluessel.pauschalen() });
    },
    meta: { fehler: "Nicht eingetragen" },
  });

  const loeschen = useMutation({
    mutationFn: loeschePauschalzahlung,
    onSuccess: () => qc.invalidateQueries({ queryKey: auslagenSchluessel.pauschalen() }),
    meta: { fehler: "Nicht gelöscht" },
  });

  const imJahr = zahlungen.filter((z) => z.paid_on.startsWith(String(jahr)));
  const empfaenger = useMemo(() => [...new Set(imJahr.map((z) => z.user_id))], [imJahr]);
  const nameVon = (id: string) => mitglieder.find((m) => m.id === id)?.display_name ?? "Mitglied";
  const vorschau = neu && neu.user_id
    ? pauschaleStand(zahlungen, neu.user_id, Number(neu.paid_on.slice(0, 4)), neu.kind, freibetrag[neu.kind])
    : null;
  const wuerdeUeberschreiten = !!(vorschau && neu && vorschau.summe + (zahlAus(neu.amount) || 0) > freibetrag[neu.kind]);

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground max-w-prose">
        Ehrenamtspauschale ({PAUSCHALE.volunteer.paragraf}, {euro(freibetrag.volunteer)}) und Übungsleiterfreibetrag
        ({PAUSCHALE.trainer.paragraf}, {euro(freibetrag.trainer)}) sind Freibeträge je Person und Jahr – über alle
        Vereine hinweg, in denen jemand tätig ist. Für dieselbe Tätigkeit gibt es nicht beides. Die Beträge lassen
        sich im Erscheinungsbild anpassen, falls sich das Gesetz ändert.
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <Select value={String(jahr)} onValueChange={(v) => setJahr(Number(v))}>
          <SelectTrigger className="h-9 w-28" aria-label="Jahr"><SelectValue /></SelectTrigger>
          <SelectContent>
            {[0, 1, 2, 3].map((d) => new Date().getFullYear() - d).map((j) => <SelectItem key={j} value={String(j)}>{j}</SelectItem>)}
          </SelectContent>
        </Select>
        {!neu && (
          <Button size="sm" variant="outline" onClick={() => setNeu({ user_id: "", kind: "volunteer", amount: "", paid_on: heuteIso(), note: "" })}>
            <Plus size={14} className="mr-1" /> Auszahlung eintragen
          </Button>
        )}
      </div>

      {neu && (
        <div className="rounded-lg border bg-muted/30 p-3 space-y-3">
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="sm:col-span-2">
              <Feld label="Mitglied" labelClassName="text-xs">
                <Select value={neu.user_id} onValueChange={(v) => setNeu({ ...neu, user_id: v })}>
                  <SelectTrigger className="h-9"><SelectValue placeholder="Wer?" /></SelectTrigger>
                  <SelectContent>
                    {mitglieder.map((m) => <SelectItem key={m.id} value={m.id}>{m.display_name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Feld>
            </div>
            <div className="sm:col-span-2">
              <Feld label="Art" labelClassName="text-xs">
                <Select value={neu.kind} onValueChange={(v) => setNeu({ ...neu, kind: v as PauschalArt })}>
                  <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {(Object.keys(PAUSCHALE) as PauschalArt[]).map((k) => <SelectItem key={k} value={k}>{PAUSCHALE[k].label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Feld>
            </div>
            <div>
              <Feld label="Betrag in €" labelClassName="text-xs">
                <Input className="h-9" inputMode="decimal" value={neu.amount} onChange={(e) => setNeu({ ...neu, amount: e.target.value })} />
              </Feld>
            </div>
            <div>
              <Feld label="Ausgezahlt am" labelClassName="text-xs">
                <Input className="h-9" type="date" value={neu.paid_on} onChange={(e) => setNeu({ ...neu, paid_on: e.target.value })} />
              </Feld>
            </div>
            <div className="sm:col-span-2">
              <Feld label="Notiz (optional)" labelClassName="text-xs">
                <Input className="h-9" value={neu.note} onChange={(e) => setNeu({ ...neu, note: e.target.value })} placeholder="z. B. Leitung Schaukampftraining" />
              </Feld>
            </div>
          </div>
          {vorschau && (
            <p className={`text-xs flex items-center gap-1 ${wuerdeUeberschreiten ? "text-destructive" : "text-muted-foreground"}`}>
              {wuerdeUeberschreiten && <AlertTriangle size={13} />}
              Bisher {neu!.paid_on.slice(0, 4)}: {euro(vorschau.summe)} von {euro(freibetrag[neu!.kind])}
              {wuerdeUeberschreiten && " – mit dieser Zahlung wird der Freibetrag überschritten."}
            </p>
          )}
          <div className="flex gap-2">
            <Button size="sm" onClick={() => eintragen.mutate()} disabled={!neu.user_id || !(zahlAus(neu.amount) > 0) || !neu.paid_on || eintragen.isPending}>
              Eintragen
            </Button>
            <Button size="sm" variant="outline" onClick={() => setNeu(null)}>Abbrechen</Button>
          </div>
        </div>
      )}

      {empfaenger.length === 0 ? (
        <p className="text-sm text-muted-foreground">{jahr}: keine Pauschalen ausgezahlt.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">Mitglied</th>
                <th scope="col" className="px-3 py-2 font-medium">{PAUSCHALE.volunteer.label}</th>
                <th scope="col" className="px-3 py-2 font-medium">{PAUSCHALE.trainer.label}</th>
                <th scope="col" className="px-3 py-2 font-medium">Zahlungen</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {empfaenger.map((id) => (
                <tr key={id}>
                  <td className="px-3 py-2 whitespace-nowrap">{nameVon(id)}</td>
                  {(["volunteer", "trainer"] as PauschalArt[]).map((art) => {
                    const s = pauschaleStand(zahlungen, id, jahr, art, freibetrag[art]);
                    return (
                      <td key={art} className={`px-3 py-2 whitespace-nowrap ${s.ueberschritten ? "text-destructive font-medium" : ""}`}>
                        {s.summe > 0 ? `${euro(s.summe)} von ${euro(freibetrag[art])}` : "–"}
                        {s.ueberschritten && " (überschritten)"}
                      </td>
                    );
                  })}
                  <td className="px-3 py-2 text-xs">
                    {imJahr.filter((z) => z.user_id === id).map((z) => (
                      <div key={z.id}>
                        <span className="flex items-center gap-1 whitespace-nowrap">
                          {datumDe(z.paid_on)}: {euro(z.amount)} ({PAUSCHALE[z.kind].label})
                          <button type="button" className="text-muted-foreground hover:text-destructive"
                            aria-label={`Zahlung vom ${datumDe(z.paid_on)} über ${euro(z.amount)} löschen`}
                            aria-expanded={loeschenId === z.id}
                            onClick={() => setLoeschenId(loeschenId === z.id ? null : z.id)}>
                            <Trash2 size={12} />
                          </button>
                        </span>
                        {loeschenId === z.id && (
                          <Rueckfrage
                            className="my-2"
                            frage={`Zahlung vom ${datumDe(z.paid_on)} über ${euro(z.amount)} an ${nameVon(id)} löschen?`}
                            onBestaetigen={() => { setLoeschenId(null); loeschen.mutate(z.id); }}
                            onAbbrechen={() => setLoeschenId(null)}
                          />
                        )}
                      </div>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
