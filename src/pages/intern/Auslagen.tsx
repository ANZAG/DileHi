import { useMemo, useState } from "react";
import { EINBLENDEN_SEITE } from "@/lib/einblenden";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  auslagenSchluessel, entscheideAuslage, ladeAlleAuslagen, ladeAuslagenTermine, ladeFreibetraege, ladeMeineAuslagen,
  ladePauschalzahlungen, legeAuslageAn, legePauschalzahlungAn, loescheAuslage, loeschePauschalzahlung,
  zaehleOffeneAuslagen, type AuslagenTermin,
} from "@/daten/auslagen";
import { useMitgliederverzeichnis } from "@/daten/mitglieder";
import { AlertTriangle, Check, FileImage, Loader2, Plus, Receipt, Trash2, Wallet, X } from "lucide-react";
import { Seitenkopf } from "@/components/intern/Seitenkopf";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { SEITE } from "@/lib/layout";
import { datumDe, heuteIso } from "@/lib/datum";
import {
  belegPfad, euro, FREIBETRAG_VORGABE, KATEGORIE, PAUSCHALE, pauschaleStand, STATUS,
  type Auslage, type Kategorie, type PauschalArt,
} from "@/hooks/useAuslagen";
import { supabase } from "@/integrations/supabase/client";
import { Feld } from "@/components/ui/feld";
import { Rueckfrage, RueckfrageMitGrund } from "@/components/ui/rueckfrage";
import { useWegklappen, Wegklappen } from "@/components/ui/wegklappen";

type Termin = AuslagenTermin;

const KEINE = "__keine__";

/**
 * Auslagen einreichen und erstatten. Die Kasse sieht zusätzlich, was zu prüfen
 * und zu überweisen ist, und wie viel der Freibeträge je Mitglied und Jahr verbraucht ist.
 */
export default function Auslagen() {
  const { hasPermission } = useAuth();
  const kasse = hasPermission("expenses.manage");
  const [ansicht, setAnsicht] = useState<"meine" | "pruefen" | "pauschalen">("meine");

  const { data: offen = 0 } = useQuery({
    queryKey: auslagenSchluessel.zuPruefenAnzahl(),
    queryFn: zaehleOffeneAuslagen,
    enabled: kasse,
  });

  return (
    <div className={SEITE}>
      <div className={EINBLENDEN_SEITE}>
        <Seitenkopf
          titel="Auslagen"
          untertitel="Was du für den Verein bezahlt hast, mit Beleg einreichen und erstattet bekommen."
        />

        {kasse && (
          <div className="mb-6 flex flex-wrap gap-1 border-b">
            {([
              ["meine", "Meine Auslagen"],
              ["pruefen", `Zu prüfen und zu erstatten${offen ? ` (${offen})` : ""}`],
              ["pauschalen", "Pauschalen"],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setAnsicht(id)}
                aria-current={ansicht === id ? "true" : undefined}
                className={`px-3 py-2 text-sm -mb-px border-b-2 ${ansicht === id ? "border-primary text-foreground font-semibold" : "border-transparent text-muted-foreground hover:text-foreground"}`}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {ansicht === "meine" && <MeineAuslagen />}
        {kasse && ansicht === "pruefen" && <Pruefen />}
        {kasse && ansicht === "pauschalen" && <Pauschalen />}
      </div>
    </div>
  );
}

function useTermine() {
  return useQuery({
    queryKey: auslagenSchluessel.termine(),
    queryFn: () => ladeAuslagenTermine(),
  });
}

/** Das Verzeichnis aller Mitglieder, nach Namen sortiert – auch Ausgetretene haben Auslagen. */
function useMitglieder() {
  const { data } = useMitgliederverzeichnis();
  const sortiert = useMemo(
    () => [...(data ?? [])].sort((a, b) => a.display_name.localeCompare(b.display_name, "de")),
    [data],
  );
  return { data: sortiert };
}

/** Beleg in einem neuen Tab öffnen – über eine Adresse, die nur kurz gilt. */
async function belegOeffnen(pfad: string) {
  const { data, error } = await supabase.storage.from("receipts").createSignedUrl(pfad, 120);
  if (error || !data?.signedUrl) throw new Error(error?.message ?? "Der Beleg ließ sich nicht öffnen.");
  window.open(data.signedUrl, "_blank", "noopener");
}

function MeineAuslagen() {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data: termine = [] } = useTermine();
  const [formular, setFormular] = useState(false);
  const [zurueckziehenId, setZurueckziehenId] = useState<string | null>(null);

  const { data: meine = [], isLoading } = useQuery({
    queryKey: auslagenSchluessel.meine(user?.id),
    queryFn: () => ladeMeineAuslagen(user!.id),
    enabled: !!user,
  });

  const { wegklappen, istWeg } = useWegklappen();
  const zurueckziehen = useMutation({
    mutationFn: async (a: Auslage) => {
      await loescheAuslage(a.id);
      if (a.receipt_path) await supabase.storage.from("receipts").remove([a.receipt_path]);
    },
    onSuccess: (_, a) => wegklappen(a.id, () => qc.invalidateQueries({ queryKey: auslagenSchluessel.alle })),
    onError: (err: Error) => toast({ title: "Nicht zurückgezogen", description: err.message, variant: "destructive" }),
  });

  const offenSumme = meine.filter((a) => a.status === "submitted" || a.status === "approved").reduce((s, a) => s + Number(a.amount), 0);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {offenSumme > 0 ? `Noch offen: ${euro(offenSumme)}` : "Nichts offen."}
        </p>
        {!formular && (
          <Button size="sm" onClick={() => setFormular(true)}>
            <Plus size={15} className="mr-1" /> Auslage einreichen
          </Button>
        )}
      </div>

      {formular && <Einreichen termine={termine} onFertig={() => setFormular(false)} />}

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Lade …</p>
      ) : meine.length === 0 ? (
        <div className="py-12 text-center border rounded-lg bg-card">
          <Receipt className="mx-auto mb-3 text-muted-foreground" size={30} />
          <p className="text-sm text-muted-foreground">Noch keine Auslagen eingereicht.</p>
        </div>
      ) : (
        <ul className="divide-y rounded-lg border bg-card">
          {meine.map((a) => (
            <Wegklappen key={a.id} als="li" weg={istWeg(a.id)}>
              <div className="p-3 flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium break-words">{a.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {euro(a.amount)} · {KATEGORIE[a.category]} · {datumDe(a.spent_on)}
                    {a.event_id && termine.find((t) => t.id === a.event_id) && ` · ${termine.find((t) => t.id === a.event_id)!.title}`}
                  </p>
                  {a.decision_note && <p className="text-xs mt-1 break-words">Kasse: {a.decision_note}</p>}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <span className={`text-xs px-2 py-0.5 rounded ${STATUS[a.status].farbe}`}>{STATUS[a.status].label}</span>
                  {a.receipt_path && (
                    <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={`Beleg zu „${a.title}“ ansehen`}
                      onClick={() => belegOeffnen(a.receipt_path!).catch((e: Error) => toast({ title: "Beleg", description: e.message, variant: "destructive" }))}>
                      <FileImage size={14} />
                    </Button>
                  )}
                  {a.status === "submitted" && (
                    <Button size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground hover:text-destructive" aria-label={`„${a.title}“ zurückziehen`}
                      aria-expanded={zurueckziehenId === a.id}
                      onClick={() => setZurueckziehenId(zurueckziehenId === a.id ? null : a.id)}>
                      <Trash2 size={14} />
                    </Button>
                  )}
                </div>
                {zurueckziehenId === a.id && (
                  <Rueckfrage
                    className="basis-full border-t pt-3"
                    frage={`Auslage „${a.title}“ über ${euro(a.amount)} zurückziehen?`}
                    hinweis={a.receipt_path ? "Der Beleg wird mitgelöscht." : undefined}
                    bestaetigen="Ja, zurückziehen"
                    onBestaetigen={() => { setZurueckziehenId(null); zurueckziehen.mutate(a); }}
                    onAbbrechen={() => setZurueckziehenId(null)}
                  />
                )}
              </div>
            </Wegklappen>
          ))}
        </ul>
      )}
    </section>
  );
}

function Einreichen({ termine, onFertig }: { termine: Termin[]; onFertig: () => void }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [titel, setTitel] = useState("");
  const [kategorie, setKategorie] = useState<Kategorie>("material");
  const [betrag, setBetrag] = useState("");
  const [datum, setDatum] = useState(heuteIso());
  const [termin, setTermin] = useState(KEINE);
  const [notiz, setNotiz] = useState("");
  const [beleg, setBeleg] = useState<File | null>(null);

  const betragZahl = Number(betrag.replace(",", "."));

  const einreichen = useMutation({
    mutationFn: async () => {
      // Scheitert die Auslage, wird der Beleg wieder entfernt – sonst läge ein
      // Foto ohne Zweck im Speicher.
      const pfad = belegPfad(user!.id, beleg!.name);
      const { error: hochladen } = await supabase.storage.from("receipts").upload(pfad, beleg!, { contentType: beleg!.type || undefined });
      if (hochladen) throw new Error(`Beleg nicht hochgeladen: ${hochladen.message}`);
      try {
        await legeAuslageAn({
          user_id: user!.id,
          title: titel.trim(),
          category: kategorie,
          amount: Math.round(betragZahl * 100) / 100,
          spent_on: datum,
          event_id: termin === KEINE ? null : termin,
          note: notiz.trim() || null,
          receipt_path: pfad,
        });
      } catch (fehler) {
        await supabase.storage.from("receipts").remove([pfad]);
        throw fehler;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: auslagenSchluessel.alle });
      toast({ variant: "erfolg", title: "Eingereicht", description: "Die Kasse bekommt Bescheid." });
      onFertig();
    },
    onError: (err: Error) => toast({ title: "Nicht eingereicht", description: err.message, variant: "destructive" }),
  });

  return (
    <div className="rounded-lg border bg-muted/30 p-4 space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Feld label="Wofür?" labelClassName="text-xs">
            <Input className="h-9" value={titel} onChange={(e) => setTitel(e.target.value)} placeholder="z. B. Lampenöl fürs Lager" />
          </Feld>
        </div>
        <div>
          <Feld label="Betrag in €" labelClassName="text-xs">
            <Input className="h-9" inputMode="decimal" value={betrag} onChange={(e) => setBetrag(e.target.value)} placeholder="12,50" />
          </Feld>
        </div>
        <div>
          <Feld label="Bezahlt am" labelClassName="text-xs">
            <Input className="h-9" type="date" value={datum} max={heuteIso()} onChange={(e) => setDatum(e.target.value)} />
          </Feld>
        </div>
        <div>
          <Feld label="Art" labelClassName="text-xs">
            <Select value={kategorie} onValueChange={(v) => setKategorie(v as Kategorie)}>
              <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                {(Object.keys(KATEGORIE) as Kategorie[]).map((k) => <SelectItem key={k} value={k}>{KATEGORIE[k]}</SelectItem>)}
              </SelectContent>
            </Select>
          </Feld>
        </div>
        <div>
          <Feld label="Für eine Veranstaltung (optional)" labelClassName="text-xs">
            <Select value={termin} onValueChange={setTermin}>
              <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={KEINE}>keine</SelectItem>
                {termine.map((t) => <SelectItem key={t.id} value={t.id}>{t.title} ({datumDe(t.start_date.slice(0, 10))})</SelectItem>)}
              </SelectContent>
            </Select>
          </Feld>
        </div>
        <div className="sm:col-span-2">
          <Feld label="Beleg (Foto oder PDF)" labelClassName="text-xs">
            <Input
              className="h-9 bg-background"
              type="file"
              accept="image/*,application/pdf"
              onChange={(e) => setBeleg(e.target.files?.[0] ?? null)}
            />
          </Feld>
          <p className="text-xs text-muted-foreground mt-1">
            Ohne Beleg keine Erstattung. Sehen können ihn nur du und die Kasse.
          </p>
        </div>
        <div className="sm:col-span-2">
          <Feld label="Notiz (optional)" labelClassName="text-xs">
            <Input className="h-9" value={notiz} onChange={(e) => setNotiz(e.target.value)} placeholder="z. B. abweichende Kontoverbindung" />
          </Feld>
        </div>
      </div>
      <div className="flex gap-2">
        <Button
          size="sm"
          onClick={() => einreichen.mutate()}
          disabled={!titel.trim() || !(betragZahl > 0) || !datum || !beleg || einreichen.isPending}
        >
          {einreichen.isPending && <Loader2 size={14} className="mr-1 animate-spin" />} Einreichen
        </Button>
        <Button size="sm" variant="outline" onClick={onFertig}>Abbrechen</Button>
      </div>
    </div>
  );
}

function Pruefen() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data: mitglieder = [] } = useMitglieder();
  const { data: termine = [] } = useTermine();
  const [ablehnenId, setAblehnenId] = useState<string | null>(null);

  const { data: auslagen = [], isLoading } = useQuery({
    queryKey: auslagenSchluessel.liste(),
    queryFn: ladeAlleAuslagen,
  });

  const aendern = useMutation({
    mutationFn: ({ id, status, notiz }: { id: string; status: Auslage["status"]; notiz?: string | null }) =>
      entscheideAuslage(id, status, notiz),
    onSuccess: () => qc.invalidateQueries({ queryKey: auslagenSchluessel.alle }),
    onError: (err: Error) => toast({ title: "Nicht geändert", description: err.message, variant: "destructive" }),
  });

  const nameVon = (id: string) => mitglieder.find((m) => m.id === id)?.display_name ?? "Mitglied";
  const zuPruefen = auslagen.filter((a) => a.status === "submitted");
  const zuErstatten = auslagen.filter((a) => a.status === "approved");
  const erledigt = auslagen.filter((a) => a.status === "paid" || a.status === "rejected").reverse().slice(0, 20);

  const zeile = (a: Auslage, knoepfe: React.ReactNode, darunter?: React.ReactNode) => (
    <PruefZeile
      key={a.id}
      a={a}
      name={nameVon(a.user_id)}
      termin={termine.find((t) => t.id === a.event_id)?.title}
      knoepfe={knoepfe}
      darunter={darunter}
    />
  );

  if (isLoading) return <p className="text-sm text-muted-foreground">Lade …</p>;

  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <h2 className="font-medium">Zu prüfen ({zuPruefen.length})</h2>
        {zuPruefen.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nichts zu prüfen.</p>
        ) : (
          <ul className="divide-y rounded-lg border bg-card">
            {zuPruefen.map((a) => zeile(a, (
              <>
                <Button size="sm" variant="outline" className="h-8" aria-label={`„${a.title}“ genehmigen`}
                  onClick={() => aendern.mutate({ id: a.id, status: "approved" })}>
                  <Check size={14} className="mr-1" /> Genehmigen
                </Button>
                <Button size="sm" variant="ghost" className="h-8 text-destructive" aria-label={`„${a.title}“ ablehnen`}
                  aria-expanded={ablehnenId === a.id}
                  onClick={() => setAblehnenId(ablehnenId === a.id ? null : a.id)}>
                  <X size={14} className="mr-1" /> Ablehnen
                </Button>
              </>
            ), ablehnenId === a.id && (
              <RueckfrageMitGrund
                frage={`Warum wird „${a.title}“ abgelehnt?`}
                hinweis="Das Mitglied sieht diesen Vermerk."
                bestaetigen="Ablehnen"
                beschaeftigt={aendern.isPending}
                onBestaetigen={(grund) => {
                  setAblehnenId(null);
                  aendern.mutate({ id: a.id, status: "rejected", notiz: grund || null });
                }}
                onAbbrechen={() => setAblehnenId(null)}
              />
            )))}
          </ul>
        )}
      </section>

      <section className="space-y-2">
        {/* „Zu erstatten (1, 8,00 €)“ las sich wie eine Aufzählung: das Komma
            der Zahl und das Komma des Betrags sahen gleich aus. */}
        <h2 className="font-medium">
          Zu erstatten ({zuErstatten.length})
          {zuErstatten.length > 0 && ` · zusammen ${euro(zuErstatten.reduce((s, a) => s + Number(a.amount), 0))}`}
        </h2>
        {zuErstatten.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nichts zu überweisen.</p>
        ) : (
          <ul className="divide-y rounded-lg border bg-card">
            {zuErstatten.map((a) => zeile(a, (
              <Button size="sm" variant="outline" className="h-8" aria-label={`„${a.title}“ als erstattet eintragen`}
                onClick={() => aendern.mutate({ id: a.id, status: "paid" })}>
                <Wallet size={14} className="mr-1" /> Erstattet
              </Button>
            )))}
          </ul>
        )}
      </section>

      {erledigt.length > 0 && (
        <details className="rounded-lg border">
          <summary className="cursor-pointer select-none p-3 text-sm font-medium">Zuletzt erledigt</summary>
          <ul className="divide-y border-t">
            {erledigt.map((a) => zeile(a, (
              <span className={`text-xs px-2 py-0.5 rounded ${STATUS[a.status].farbe}`}>{STATUS[a.status].label}</span>
            )))}
          </ul>
        </details>
      )}
    </div>
  );
}

/** Eine Auslage in der Prüfliste der Kasse, mit den Knöpfen, die gerade passen. */
function PruefZeile({ a, name, termin, knoepfe, darunter }: {
  a: Auslage;
  name: string;
  termin?: string;
  knoepfe: React.ReactNode;
  /** Platz für eine Rückfrage zur ganzen Zeile, etwa den Ablehnungsgrund. */
  darunter?: React.ReactNode;
}) {
  const { toast } = useToast();
  return (
    <li className="p-3 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-sm font-medium break-words">{name}: {a.title}</p>
        <p className="text-xs text-muted-foreground">
          {euro(a.amount)} · {KATEGORIE[a.category]} · {datumDe(a.spent_on)}
          {termin && ` · ${termin}`}
        </p>
        {a.note && <p className="text-xs mt-1 break-words">{a.note}</p>}
        {a.decision_note && <p className="text-xs mt-1 text-muted-foreground break-words">Vermerk: {a.decision_note}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-1 shrink-0">
        {a.receipt_path && (
          <Button size="sm" variant="ghost" className="h-8" aria-label={`Beleg zu „${a.title}“ ansehen`}
            onClick={() => belegOeffnen(a.receipt_path!).catch((e: Error) => toast({ title: "Beleg", description: e.message, variant: "destructive" }))}>
            <FileImage size={14} className="mr-1" /> Beleg
          </Button>
        )}
        {knoepfe}
      </div>
      {darunter && <div className="basis-full border-t pt-3">{darunter}</div>}
    </li>
  );
}

function Pauschalen() {
  const { toast } = useToast();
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
        amount: Math.round(Number(neu!.amount.replace(",", ".")) * 100) / 100,
        paid_on: neu!.paid_on,
        note: neu!.note.trim() || null,
      }),
    onSuccess: () => {
      setNeu(null);
      qc.invalidateQueries({ queryKey: auslagenSchluessel.pauschalen() });
    },
    onError: (err: Error) => toast({ title: "Nicht eingetragen", description: err.message, variant: "destructive" }),
  });

  const loeschen = useMutation({
    mutationFn: loeschePauschalzahlung,
    onSuccess: () => qc.invalidateQueries({ queryKey: auslagenSchluessel.pauschalen() }),
    onError: (err: Error) => toast({ title: "Nicht gelöscht", description: err.message, variant: "destructive" }),
  });

  const imJahr = zahlungen.filter((z) => z.paid_on.startsWith(String(jahr)));
  const empfaenger = useMemo(() => [...new Set(imJahr.map((z) => z.user_id))], [imJahr]);
  const nameVon = (id: string) => mitglieder.find((m) => m.id === id)?.display_name ?? "Mitglied";
  const vorschau = neu && neu.user_id
    ? pauschaleStand(zahlungen, neu.user_id, Number(neu.paid_on.slice(0, 4)), neu.kind, freibetrag[neu.kind])
    : null;
  const wuerdeUeberschreiten = !!(vorschau && neu && vorschau.summe + (Number(neu.amount.replace(",", ".")) || 0) > freibetrag[neu.kind]);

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
            <Button size="sm" onClick={() => eintragen.mutate()} disabled={!neu.user_id || !(Number(neu.amount.replace(",", ".")) > 0) || !neu.paid_on || eintragen.isPending}>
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
