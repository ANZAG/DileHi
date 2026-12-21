import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { einstellungSchluessel } from "@/daten/einstellungen";
import { mitgliedSchluessel } from "@/daten/mitglieder";
import {
  aendereRolle, ladeRollenMitStand, legeRolleAn, loescheRolle, rollenSchluessel, setzeStandardrolle,
  type RolleMitStand,
} from "@/daten/rollen";
import type { TablesUpdate } from "@/integrations/supabase/types";
import { useWoerter } from "@/hooks/useBranding";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Hilfe } from "@/components/Hilfe";
import { SofortGespeichert } from "@/components/SofortGespeichert";
import { Feld } from "@/components/ui/feld";
import { SortierbareListe } from "@/components/ui/sortierbar";
import { speichereReihenfolge, type Platz } from "@/daten/reihenfolge";

type Role = RolleMitStand;


/**
 * Rollen anlegen, umbenennen, entfernen.
 *
 * Was eine Rolle *darf*, steht in der Rechteverwaltung; hier nur, welche es
 * gibt und was sie über sich aussagt.
 */
export default function RollenAdmin() {
  const woerter = useWoerter();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [neuOffen, setNeuOffen] = useState(false);
  const [neuLabel, setNeuLabel] = useState("");
  const [nachfrage, setNachfrage] = useState<Role | null>(null);

  const { data: rollen = [], isLoading } = useQuery({
    queryKey: rollenSchluessel.stand(),
    queryFn: ladeRollenMitStand,
  });

  const erneuern = () => {
    // Stand, Rechte und Standardrolle – und die Einstellungen, in denen sie steht.
    qc.invalidateQueries({ queryKey: rollenSchluessel.alle });
    qc.invalidateQueries({ queryKey: einstellungSchluessel.alle });
    qc.invalidateQueries({ queryKey: mitgliedSchluessel.rollenkatalog() });
    qc.invalidateQueries({ queryKey: mitgliedSchluessel.liste() });
  };

  const sortieren = useMutation({
    mutationFn: (plaetze: Platz[]) => speichereReihenfolge("role_catalog", plaetze),
    onSettled: erneuern,
    onError: (err: Error) => toast({ title: "Reihenfolge nicht gespeichert", description: err.message, variant: "destructive" }),
  });

  const aendern = useMutation({
    mutationFn: ({ key, werte }: { key: string; werte: TablesUpdate<"role_catalog"> }) => aendereRolle(key, werte),
    onSuccess: erneuern,
    onError: (e: Error) =>
      toast({ title: "Nicht gespeichert", description: e.message, variant: "destructive" }),
  });

  const standardSetzen = useMutation({
    mutationFn: setzeStandardrolle,
    onSuccess: () => {
      erneuern();
      toast({ variant: "erfolg", title: "Standardrolle geändert" });
    },
    onError: (e: Error) =>
      toast({ title: "Nicht gespeichert", description: e.message, variant: "destructive" }),
  });

  const anlegen = useMutation({
    mutationFn: async () => {
      const label = neuLabel.trim();
      // Der Schlüssel steht später in user_roles und soll dort lesbar sein.
      const key = label.toLowerCase()
        .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
        .replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 30);
      if (!key) throw new Error("Die Beschriftung ergibt keinen brauchbaren Schlüssel.");
      const letzte = rollen[rollen.length - 1]?.sort_order ?? 0;
      await legeRolleAn({ key, label, sort_order: letzte + 10 });
    },
    onSuccess: () => {
      setNeuOffen(false);
      setNeuLabel("");
      erneuern();
      toast({
        variant: "erfolg",
        title: "Rolle angelegt",
        description: "Was sie darf, stellst du nebenan unter Berechtigungen ein.",
      });
    },
    onError: (e: Error) =>
      toast({ title: "Nicht angelegt", description: e.message, variant: "destructive" }),
  });

  const loeschen = useMutation({
    mutationFn: loescheRolle,
    onSuccess: () => {
      setNachfrage(null);
      erneuern();
      toast({ variant: "erfolg", title: "Rolle entfernt" });
    },
    onError: (e: Error) => {
      setNachfrage(null);
      // Die Datenbank sagt selbst, warum es nicht geht – Grundausstattung,
      // noch besetzt, oder die letzte mit Rechteverwaltung.
      toast({ title: "Nicht möglich", description: e.message, variant: "destructive" });
    },
  });

  if (isLoading) {
    return (
      <div className="py-12 flex justify-center">
        <Loader2 className="animate-spin text-muted-foreground" size={20} />
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h2 className="font-serif text-lg font-semibold">
            Rollen <SofortGespeichert />
          </h2>
          <p className="text-sm text-muted-foreground max-w-prose">
            Ämter und Gruppen bei euch, etwa Kasse oder Jugendleitung. Wer welche Rolle hat, legst du unter „Mitglieder“ fest; was sie darf, unter „Berechtigungen“.
          </p>
        </div>
        {!neuOffen && (
          <Button size="sm" onClick={() => setNeuOffen(true)}>
            <Plus size={15} className="mr-1" /> Rolle anlegen
          </Button>
        )}
      </div>

      {neuOffen && (
        <div className="flex flex-wrap items-center gap-2 mb-4 p-3 rounded-lg border bg-card">
          <Input
            autoFocus
            value={neuLabel}
            onChange={(e) => setNeuLabel(e.target.value)}
            aria-label="Beschriftung der neuen Rolle"
            placeholder="z. B. Zeugwart"
            className="h-9 flex-1 min-w-40"
          />
          <Button size="sm" disabled={!neuLabel.trim() || anlegen.isPending} onClick={() => anlegen.mutate()}>
            Anlegen
          </Button>
          <Button size="sm" variant="ghost" onClick={() => { setNeuOffen(false); setNeuLabel(""); }}>
            Abbrechen
          </Button>
        </div>
      )}

      <SortierbareListe
        eintraege={rollen}
        schluessel={(r) => r.key}
        onReihenfolge={(plaetze) => sortieren.mutate(plaetze)}
        className="space-y-3"
        zeileClassName="flex items-start gap-1 p-4 rounded-lg border bg-card"
      >
        {(r, griff) => (
          <>
            {griff}
            <div className="min-w-0 flex-1 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <Input
                    className="h-9 font-medium"
                    aria-label={`Beschriftung der Rolle ${r.key}`}
                    defaultValue={r.label}
                    onBlur={(e) => {
                      const wert = e.target.value.trim();
                      if (wert && wert !== r.label) aendern.mutate({ key: r.key, werte: { label: wert } });
                    }}
                  />
                  <p className="text-xs text-muted-foreground mt-1">
                    <span className="font-mono">{r.key}</span>
                    {" · "}
                    {r.member_count === 1 ? "1 Mitglied" : `${r.member_count} Mitglieder`}
                    {r.is_addon && " · Zusatzrolle, wird neben der Hauptrolle vergeben"}
                    {" · "}
                    {r.permission_count === 1 ? "1 Recht" : `${r.permission_count} Rechte`}
                    {r.is_default && " · Standard für neue Mitglieder"}
                  </p>
                </div>
                {/*
                  * Kein Knopf ist versteckt: Ob eine Rolle weg darf, entscheidet
                  * die Datenbank, und sie nennt auch den Grund. Ein
                  * ausgeblendeter Knopf verschwiege ihn.
                  */}
                <Button
                  size="sm"
                  variant="ghost"
                  className="shrink-0 h-8 text-muted-foreground hover:text-destructive"
                  onClick={() => setNachfrage(r)}
                  aria-label={`${r.label} entfernen`}
                >
                  <Trash2 size={14} />
                </Button>
              </div>

              <Input
                className="h-9"
                aria-label={`Wofür ist die Rolle ${r.label} da?`}
                placeholder="Wofür ist diese Rolle da? (optional)"
                defaultValue={r.description ?? ""}
                onBlur={(e) => {
                  const wert = e.target.value.trim() || null;
                  if (wert !== r.description) aendern.mutate({ key: r.key, werte: { description: wert } });
                }}
              />

              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
                {/* Die Hilfe steht neben dem Label, nicht darin: Im Label wäre sie
                    ein zweiter Knopf, der zur selben Beschriftung gehört. */}
                <div className="flex items-center gap-1">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <Switch
                      checked={r.is_leadership}
                      onCheckedChange={(v) => aendern.mutate({ key: r.key, werte: { is_leadership: v } })}
                    />
                    <span className="text-sm">{woerter.leitungsgruppe}</span>
                  </label>
                  <Hilfe k="rolle_leitung" />
                </div>
                <div className="flex items-center gap-1">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <Switch
                      checked={r.is_board}
                      onCheckedChange={(v) => aendern.mutate({ key: r.key, werte: { is_board: v } })}
                    />
                    <span className="text-sm">{woerter.leitung}</span>
                  </label>
                  <Hilfe k="rolle_vorstand" />
                </div>
                <div className="flex items-center gap-1">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <Switch
                      checked={r.is_default}
                      disabled={r.is_default}
                      onCheckedChange={(v) => v && standardSetzen.mutate(r.key)}
                    />
                    <span className="text-sm">Standard für Neue</span>
                  </label>
                  <Hilfe k="rolle_standard" />
                </div>
                <div className="flex items-center gap-1">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <Switch
                      checked={r.public_listed}
                      onCheckedChange={(v) => aendern.mutate({ key: r.key, werte: { public_listed: v } })}
                    />
                    <span className="text-sm">Öffentlich nennen</span>
                  </label>
                  <Hilfe k="rolle_oeffentlich" />
                </div>
              </div>

              <div className="max-w-[16rem]">
                <Feld label={<>Höchstens so viele Personen <span className="text-muted-foreground font-normal">(leer = beliebig)</span></>} labelClassName="text-xs">
                  <Input
                    type="number"
                    min={1}
                    className="h-9"
                    defaultValue={r.max_holders ?? ""}
                    onBlur={(e) => {
                      const wert = e.target.value ? Number(e.target.value) : null;
                      if (wert !== r.max_holders) aendern.mutate({ key: r.key, werte: { max_holders: wert } });
                    }}
                  />
                </Feld>
              </div>
            </div>
          </>
        )}
      </SortierbareListe>

      <AlertDialog open={!!nachfrage} onOpenChange={(o) => !o && setNachfrage(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{nachfrage?.label} entfernen?</AlertDialogTitle>
            <AlertDialogDescription>
              {nachfrage && nachfrage.member_count > 0
                ? `An dieser Rolle ${nachfrage.member_count === 1 ? "hängt noch 1 Mitglied" : `hängen noch ${nachfrage.member_count} Mitglieder`}. Vergib unter „Mitglieder“ erst eine andere Rolle, dann lässt sie sich entfernen.`
                : "Die Rolle verschwindet samt ihren Berechtigungen. Niemand hat sie gerade, kein Mitglied ist betroffen."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Abbrechen</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => nachfrage && loeschen.mutate(nachfrage.key)}
              disabled={loeschen.isPending}
            >
              Entfernen
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
