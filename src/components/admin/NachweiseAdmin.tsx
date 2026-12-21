import { Fragment, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, Loader2, Plus, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import {
  aendereNachweisArt, legeNachweisAn, legeNachweisArtAn, loescheNachweis, loescheNachweisArt, nachweisSchluessel,
  setzeNachweisGeprueft, useAlleNachweise, useNachweisArten,
} from "@/daten/nachweise";
import { useMitgliederverzeichnis } from "@/daten/mitglieder";
import { gueltigBisVorschlag, nachweisStand, STAND_FARBE, standText, type NachweisArt } from "@/hooks/useNachweise";
import { Feld } from "@/components/ui/feld";
import { Rueckfrage } from "@/components/ui/rueckfrage";
import { SortierbareListe } from "@/components/ui/sortierbar";
import { speichereReihenfolge, type Platz } from "@/daten/reihenfolge";

interface Mitglied {
  id: string;
  display_name: string;
}

/**
 * Nachweise in der Verwaltung: wer was hat, was bald abläuft, und welche
 * Arten es gibt.
 *
 * Die Übersicht beginnt mit dem, was Aufmerksamkeit braucht – abgelaufen oder
 * bald fällig –, damit es in der langen Liste nicht untergeht.
 */
export default function NachweiseAdmin() {
  const { hasPermission } = useAuth();
  const darfVerwalten = hasPermission("certificates.manage");

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-serif text-lg font-semibold">Nachweise</h2>
        <p className="text-sm text-muted-foreground max-w-prose">
          Qualifikationen mit Ablaufdatum. Mitglieder tragen sie in ihrem Profil ein, DING erinnert sie vor dem
          Ablauf in der Glocke und in der Abendmail. Die Leitung einer Veranstaltung sieht bei den Zusagen, wer
          welchen gültigen Nachweis hat.
        </p>
      </div>
      <Uebersicht darfVerwalten={darfVerwalten} />
      {darfVerwalten && <Arten />}
    </div>
  );
}

function Uebersicht({ darfVerwalten }: { darfVerwalten: boolean }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data: arten = [] } = useNachweisArten();
  const { data: nachweise = [], isLoading } = useAlleNachweise(true);
  const { data: verzeichnis } = useMitgliederverzeichnis();
  const mitglieder: Mitglied[] = useMemo(
    () => [...(verzeichnis ?? [])].sort((a, b) => a.display_name.localeCompare(b.display_name, "de")),
    [verzeichnis],
  );

  const [ansicht, setAnsicht] = useState<"aufmerksamkeit" | "alle">("aufmerksamkeit");
  const [suche, setSuche] = useState("");
  const [neu, setNeu] = useState<{ user_id: string; type_id: string; issued_on: string; valid_until: string } | null>(null);
  const [loeschenId, setLoeschenId] = useState<string | null>(null);

  const artVon = (id: string) => arten.find((a) => a.id === id);
  const nameVon = (id: string) => mitglieder.find((m) => m.id === id)?.display_name ?? "Mitglied";

  const zeilen = useMemo(() => {
    const begriff = suche.trim().toLowerCase();
    return nachweise
      .map((n) => ({ n, art: artVon(n.type_id), name: nameVon(n.user_id), ...nachweisStand(n, artVon(n.type_id)) }))
      .filter((z) => ansicht === "alle" || z.stand === "abgelaufen" || z.stand === "laeuft_ab")
      .filter((z) => !begriff || z.name.toLowerCase().includes(begriff) || (z.art?.label ?? "").toLowerCase().includes(begriff))
      .sort((a, b) => (a.tage ?? Infinity) - (b.tage ?? Infinity) || a.name.localeCompare(b.name, "de"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nachweise, arten, mitglieder, ansicht, suche]);

  const pruefen = useMutation({
    mutationFn: ({ id, geprueft }: { id: string; geprueft: boolean }) =>
      setzeNachweisGeprueft(id, geprueft ? user!.id : null),
    onSuccess: () => qc.invalidateQueries({ queryKey: nachweisSchluessel.alle }),
    onError: (err: Error) => toast({ title: "Nicht geändert", description: err.message, variant: "destructive" }),
  });

  const loeschen = useMutation({
    mutationFn: loescheNachweis,
    onSuccess: () => qc.invalidateQueries({ queryKey: nachweisSchluessel.alle }),
    onError: (err: Error) => toast({ title: "Nicht gelöscht", description: err.message, variant: "destructive" }),
  });

  const eintragen = useMutation({
    mutationFn: () =>
      legeNachweisAn({
        user_id: neu!.user_id,
        type_id: neu!.type_id,
        issued_on: neu!.issued_on || null,
        valid_until: neu!.valid_until || null,
      }),
    onSuccess: () => {
      setNeu(null);
      qc.invalidateQueries({ queryKey: nachweisSchluessel.alle });
      toast({ variant: "erfolg", title: "Nachweis eingetragen" });
    },
    onError: (err: Error) => toast({ title: "Nicht eingetragen", description: err.message, variant: "destructive" }),
  });

  const aufmerksamkeit = nachweise.filter((n) => {
    const s = nachweisStand(n, artVon(n.type_id)).stand;
    return s === "abgelaufen" || s === "laeuft_ab";
  }).length;

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-medium">Übersicht</h3>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setAnsicht("aufmerksamkeit")}
              className={`px-2.5 py-1 rounded ${ansicht === "aufmerksamkeit" ? "bg-primary text-primary-foreground" : ""}`}
            >
              Abgelaufen oder bald fällig ({aufmerksamkeit})
            </button>
            <button
              type="button"
              onClick={() => setAnsicht("alle")}
              className={`px-2.5 py-1 rounded ${ansicht === "alle" ? "bg-primary text-primary-foreground" : ""}`}
            >
              Alle ({nachweise.length})
            </button>
          </div>
          <Input
            value={suche}
            onChange={(e) => setSuche(e.target.value)}
            placeholder="Name oder Nachweis"
            className="h-8 w-44 text-sm"
          />
          {darfVerwalten && !neu && arten.some((a) => a.is_active) && (
            <Button size="sm" variant="outline" onClick={() => setNeu({ user_id: "", type_id: "", issued_on: "", valid_until: "" })}>
              <Plus size={14} className="mr-1" /> Für ein Mitglied eintragen
            </Button>
          )}
        </div>
      </div>

      {neu && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end rounded-lg border bg-muted/30 p-3">
          <div>
            <Feld label="Mitglied" labelClassName="text-xs">
              <Select value={neu.user_id} onValueChange={(v) => setNeu({ ...neu, user_id: v })}>
                <SelectTrigger className="h-9"><SelectValue placeholder="Wer?" /></SelectTrigger>
                <SelectContent>
                  {mitglieder.map((m) => <SelectItem key={m.id} value={m.id}>{m.display_name}</SelectItem>)}
                </SelectContent>
              </Select>
            </Feld>
          </div>
          <div>
            <Feld label="Art" labelClassName="text-xs">
              <Select
                value={neu.type_id}
                onValueChange={(v) => setNeu({
                  ...neu,
                  type_id: v,
                  valid_until: gueltigBisVorschlag(neu.issued_on || null, artVon(v)?.validity_months ?? null) ?? neu.valid_until,
                })}
              >
                <SelectTrigger className="h-9"><SelectValue placeholder="Welcher Nachweis?" /></SelectTrigger>
                <SelectContent>
                  {arten.filter((a) => a.is_active).map((a) => <SelectItem key={a.id} value={a.id}>{a.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </Feld>
          </div>
          <div>
            <Feld label="Ausgestellt am" labelClassName="text-xs">
              <Input
                type="date"
                className="h-9"
                value={neu.issued_on}
                onChange={(e) => setNeu({
                  ...neu,
                  issued_on: e.target.value,
                  valid_until: gueltigBisVorschlag(e.target.value || null, artVon(neu.type_id)?.validity_months ?? null) ?? neu.valid_until,
                })}
              />
            </Feld>
          </div>
          <div>
            <Feld label="Gültig bis" labelClassName="text-xs">
              <Input type="date" className="h-9" value={neu.valid_until} onChange={(e) => setNeu({ ...neu, valid_until: e.target.value })} />
            </Feld>
          </div>
          <div className="flex gap-2 sm:col-span-2 lg:col-span-4">
            <Button size="sm" onClick={() => eintragen.mutate()} disabled={!neu.user_id || !neu.type_id || eintragen.isPending}>
              {eintragen.isPending && <Loader2 size={14} className="mr-1 animate-spin" />} Eintragen
            </Button>
            <Button size="sm" variant="outline" onClick={() => setNeu(null)}>Abbrechen</Button>
          </div>
        </div>
      )}

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Lade …</p>
      ) : zeilen.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {ansicht === "aufmerksamkeit" ? "Nichts abgelaufen und nichts bald fällig." : "Noch keine Nachweise eingetragen."}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">Mitglied</th>
                <th className="px-3 py-2 font-medium">Nachweis</th>
                <th className="px-3 py-2 font-medium">Stand</th>
                <th className="px-3 py-2 font-medium">Geprüft</th>
                {darfVerwalten && <th className="px-3 py-2" />}
              </tr>
            </thead>
            <tbody className="divide-y">
              {zeilen.map(({ n, art, name, stand }) => (
                <Fragment key={n.id}>
                  <tr>
                    <td className="px-3 py-2 whitespace-nowrap">{name}</td>
                    <td className="px-3 py-2">{art?.label ?? "Unbekannte Art"}</td>
                    <td className="px-3 py-2">
                      <span className={`inline-block text-xs px-2 py-0.5 rounded whitespace-nowrap ${STAND_FARBE[stand]}`}>
                        {standText(n, art)}
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      {darfVerwalten ? (
                        <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={!!n.verified_at}
                            onChange={(e) => pruefen.mutate({ id: n.id, geprueft: e.target.checked })}
                            className="h-4 w-4 accent-primary"
                          />
                          {n.verified_at ? "geprüft" : "offen"}
                        </label>
                      ) : n.verified_at ? (
                        <BadgeCheck size={16} className="text-primary" aria-label="geprüft" />
                      ) : (
                        <span className="text-xs text-muted-foreground">offen</span>
                      )}
                    </td>
                    {darfVerwalten && (
                      <td className="px-3 py-2 text-right">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-destructive"
                          onClick={() => setLoeschenId(loeschenId === n.id ? null : n.id)}
                          aria-expanded={loeschenId === n.id}
                          aria-label={`${art?.label ?? "Nachweis"} von ${name} löschen`}
                        >
                          <Trash2 size={14} />
                        </Button>
                      </td>
                    )}
                  </tr>
                  {loeschenId === n.id && (
                    <tr>
                      <td colSpan={5} className="px-3 py-3">
                        <Rueckfrage
                          frage={`${art?.label ?? "Nachweis"} von ${name} löschen?`}
                          onBestaetigen={() => { setLoeschenId(null); loeschen.mutate(n.id); }}
                          onAbbrechen={() => setLoeschenId(null)}
                        />
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/** Die Arten von Nachweisen, die dieser Verein führt. */
function Arten() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data: arten = [], isLoading } = useNachweisArten();
  const [aenderungen, setAenderungen] = useState<Record<string, Partial<NachweisArt>>>({});
  const [neuLabel, setNeuLabel] = useState("");
  const [loeschenId, setLoeschenId] = useState<string | null>(null);

  const wert = <K extends keyof NachweisArt>(a: NachweisArt, feld: K): NachweisArt[K] =>
    (aenderungen[a.id]?.[feld] as NachweisArt[K] | undefined) ?? a[feld];
  const setze = (id: string, patch: Partial<NachweisArt>) =>
    setAenderungen((x) => ({ ...x, [id]: { ...x[id], ...patch } }));

  const sortieren = useMutation({
    mutationFn: (plaetze: Platz[]) => speichereReihenfolge("certificate_types", plaetze),
    onSettled: () => qc.invalidateQueries({ queryKey: nachweisSchluessel.arten() }),
    onError: (err: Error) => toast({ title: "Reihenfolge nicht gespeichert", description: err.message, variant: "destructive" }),
  });

  const speichern = useMutation({
    mutationFn: (id: string) => aendereNachweisArt(id, aenderungen[id]),
    onSuccess: (_, id) => {
      setAenderungen((x) => {
        const rest = { ...x };
        delete rest[id];
        return rest;
      });
      qc.invalidateQueries({ queryKey: nachweisSchluessel.arten() });
      toast({ variant: "erfolg", title: "Gespeichert" });
    },
    onError: (err: Error) => toast({ title: "Nicht gespeichert", description: err.message, variant: "destructive" }),
  });

  const anlegen = useMutation({
    mutationFn: async () => {
      const letzte = arten[arten.length - 1]?.sort_order ?? 0;
      await legeNachweisArtAn({ label: neuLabel.trim(), sort_order: letzte + 10 });
    },
    onSuccess: () => {
      setNeuLabel("");
      qc.invalidateQueries({ queryKey: nachweisSchluessel.arten() });
    },
    onError: (err: Error) => toast({ title: "Nicht angelegt", description: err.message, variant: "destructive" }),
  });

  const loeschen = useMutation({
    mutationFn: loescheNachweisArt,
    onSuccess: () => qc.invalidateQueries({ queryKey: nachweisSchluessel.arten() }),
    onError: (err: Error) => toast({ title: "Nicht gelöscht", description: err.message, variant: "destructive" }),
  });

  return (
    <section className="space-y-3 border-t pt-6">
      <div>
        <h3 className="font-medium">Arten von Nachweisen</h3>
        <p className="text-sm text-muted-foreground max-w-prose">
          Welche Nachweise ihr führt, etwa Erste Hilfe, Pulverschein, Befähigungsnachweis nach dem
          Sprengstoffgesetz, Anhänger-Führerschein oder Schaukampf-Einweisung. Aus der Gültigkeit in Monaten
          ergibt sich beim Eintragen das Ablaufdatum; bleibt sie leer, läuft der Nachweis nicht ab.
        </p>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Lade …</p>
      ) : (
        <div className="space-y-2">
          <SortierbareListe
            eintraege={arten}
            schluessel={(a) => a.id}
            onReihenfolge={(plaetze) => sortieren.mutate(plaetze)}
            className="space-y-2"
            zeileClassName="flex items-start gap-1 rounded-lg border p-3"
          >
            {(a, griff) => (
              <>
                {griff}
                <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[1fr_8rem_8rem_auto] sm:items-end">
                  <div>
                    <Feld label="Bezeichnung" labelClassName="text-xs">
                      <Input className="h-9" value={wert(a, "label")} onChange={(e) => setze(a.id, { label: e.target.value })} />
                    </Feld>
                  </div>
                  <div>
                    <Feld label="Gültig (Monate)" labelClassName="text-xs">
                      <Input
                        className="h-9"
                        type="number"
                        min={1}
                        max={240}
                        placeholder="unbefristet"
                        value={wert(a, "validity_months") ?? ""}
                        onChange={(e) => setze(a.id, { validity_months: e.target.value ? Number(e.target.value) : null })}
                      />
                    </Feld>
                  </div>
                  <div>
                    <Feld label="Erinnern (Tage vorher)" labelClassName="text-xs">
                      <Input
                        className="h-9"
                        type="number"
                        min={0}
                        max={365}
                        value={wert(a, "remind_days")}
                        onChange={(e) => setze(a.id, { remind_days: Math.max(0, Math.min(365, Number(e.target.value) || 0)) })}
                      />
                    </Feld>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Switch
                        checked={wert(a, "is_active")}
                        onCheckedChange={(v) => setze(a.id, { is_active: v })}
                        aria-label={`${a.label} zur Auswahl anbieten`}
                      />
                      aktiv
                    </label>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8"
                      disabled={!aenderungen[a.id] || speichern.isPending}
                      onClick={() => speichern.mutate(a.id)}
                      aria-label="Speichern"
                    >
                      <Save size={14} />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 text-muted-foreground hover:text-destructive"
                      onClick={() => setLoeschenId(loeschenId === a.id ? null : a.id)}
                      aria-expanded={loeschenId === a.id}
                      aria-label={`„${a.label}“ löschen`}
                    >
                      <Trash2 size={14} />
                    </Button>
                  </div>
                  {loeschenId === a.id && (
                    <Rueckfrage
                      className="sm:col-span-4 border-t pt-3"
                      frage={`Nachweisart „${a.label}“ löschen?`}
                      onBestaetigen={() => { setLoeschenId(null); loeschen.mutate(a.id); }}
                      onAbbrechen={() => setLoeschenId(null)}
                    />
                  )}
                </div>
              </>
            )}
          </SortierbareListe>

          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={neuLabel}
              onChange={(e) => setNeuLabel(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && neuLabel.trim()) anlegen.mutate(); }}
              placeholder="Neue Art, z. B. Pulverschein"
              className="h-9 flex-1 min-w-48 max-w-sm"
            />
            <Button size="sm" variant="outline" onClick={() => anlegen.mutate()} disabled={!neuLabel.trim() || anlegen.isPending}>
              <Plus size={14} className="mr-1" /> Anlegen
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
