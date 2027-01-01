import { useState } from "react";
import { Link } from "react-router-dom";
import { useRechte } from "@/neu/components/rollen/rechte";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, Minus, Plus, Trash2 } from "lucide-react";
import { einstellungSchluessel } from "@/daten/einstellungen";
import { mitgliedSchluessel } from "@/daten/mitglieder";
import {
  aendereRolle, ladeRollenMitStand, legeRolleAn, loescheRolle, rollenSchluessel, setzeStandardrolle,
  type RolleMitStand,
} from "@/daten/rollen";
import type { TablesUpdate } from "@/integrations/supabase/types";
import { useWoerter } from "@/hooks/useBranding";
import { useToast } from "@/hooks/use-toast";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Hilfe } from "@/components/Hilfe";
import { Feld } from "@/components/ui/feld";
import { SortierbareListe } from "@/components/ui/sortierbar";
import { naechsterPlatz } from "@/daten/reihenfolge";
import { kurzname } from "@/lib/kurzname";
import { useReihenfolge } from "@/hooks/useReihenfolge";
import { Sicherheitsfrage } from "@/components/ui/sicherheitsfrage";
import { NeueZeile } from "@/components/admin/NeueZeile";

type Role = RolleMitStand;

/** Wie viele Rechte eines Bereichs eine Rolle hat: leer, angeschnitten oder voll. */
function Ring({ name, hat, von }: { name: string; hat: number; von: number }) {
  return (
    <span className="ring-zelle" data-stand={hat === 0 ? "leer" : hat === von ? "voll" : "teil"} title={`${name}: ${hat} von ${von}`}>
      <i style={{ "--anteil": `${(hat / von) * 100}%` } as React.CSSProperties} />
      <span className="sr-only">{name} {hat} von {von}</span>
    </span>
  );
}

/**
 * Rollen im Überblick, dazu anlegen, umbenennen, entfernen.
 *
 * Geändert werden Rechte in der Rechteverwaltung; hier steht, wer was darf und
 * was eine Rolle über sich aussagt.
 */
export default function RollenAdmin() {
  const woerter = useWoerter();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [neuOffen, setNeuOffen] = useState(false);
  const [offen, setOffen] = useState<string | null>(null);
  const { bereiche, darf, anzahl } = useRechte();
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

  const sortieren = useReihenfolge("role_catalog", erneuern);

  const aendern = useMutation({
    mutationFn: ({ key, werte }: { key: string; werte: TablesUpdate<"role_catalog"> }) => aendereRolle(key, werte),
    onSuccess: erneuern,
    meta: { fehler: "Nicht gespeichert" },
  });

  const standardSetzen = useMutation({
    mutationFn: setzeStandardrolle,
    onSuccess: () => {
      erneuern();
      toast({ variant: "erfolg", title: "Standardrolle geändert" });
    },
    meta: { fehler: "Nicht gespeichert" },
  });

  const anlegen = useMutation({
    mutationFn: async (label: string) => {
      // Der Schlüssel steht später in user_roles und soll dort lesbar sein.
      const key = kurzname(label, { trenner: "_", laenge: 30 });
      if (!key) throw new Error("Die Beschriftung ergibt keinen brauchbaren Schlüssel.");
      await legeRolleAn({ key, label, sort_order: naechsterPlatz(rollen) });
    },
    onSuccess: () => {
      setNeuOffen(false);
      erneuern();
      toast({
        variant: "erfolg",
        title: "Rolle angelegt",
        description: "Was sie darf, stellst du unter „Berechtigungen“ ein.",
      });
    },
    meta: { fehler: "Nicht angelegt" },
  });

  const loeschen = useMutation({
    mutationFn: loescheRolle,
    onSuccess: () => {
      setNachfrage(null);
      erneuern();
      toast({ variant: "erfolg", title: "Rolle entfernt" });
    },
    onError: () => setNachfrage(null),
    meta: { fehler: "Nicht möglich" },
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
      <div className="rollenkopf">
        <p className="erklaert">Ein voller Ring heißt: alle Rechte in diesem Bereich. Ein Klick auf die Rolle zeigt sie einzeln.</p>
        {!neuOffen && <button type="button" className="rund schwarz" data-name="Rolle anlegen" aria-label="Rolle anlegen" onClick={() => setNeuOffen(true)}><Plus aria-hidden strokeWidth={1.8} /></button>}
      </div>

      {neuOffen && (
        <NeueZeile
          className="rolle-neu"
          label="Beschriftung der neuen Rolle"
          platzhalter="z. B. Zeugwart"
          laeuft={anlegen.isPending}
          onAnlegen={(label) => anlegen.mutate(label)}
          onAbbrechen={() => setNeuOffen(false)}
        />
      )}

      <div className="rollenraster" style={{ "--bereiche": bereiche.length } as React.CSSProperties}>
      <div className="rollenzeile kopfzeile" aria-hidden>
        <span>Rolle</span>{bereiche.map((b) => <span key={b.name}><em>{b.name}</em></span>)}
      </div>
      <SortierbareListe
        eintraege={rollen}
        schluessel={(r) => r.key}
        onReihenfolge={sortieren}
        className="rollenliste"
        zeileClassName="rollenstueck"
      >
        {(r, griff) => {
          const auf = offen === r.key;
          const teile = bereiche.map((b) => ({ ...b, hat: b.rechte.filter((x) => darf(r.key, x.key)).length }));
          const hatDavon = teile.reduce((summe, b) => summe + b.hat, 0);
          return (
          <>
            {griff}
            <button type="button" className="rollenzeile" aria-expanded={auf} onClick={() => setOffen(auf ? null : r.key)}>
              <span className="wer">
                <b>{r.label}</b>
                <small>{r.member_count === 1 ? "1 Mitglied" : `${r.member_count} Mitglieder`}, {hatDavon === anzahl ? "alle Rechte" : `${hatDavon} Rechte`}</small>
              </span>
              {teile.map((b) => <Ring key={b.name} name={b.name} hat={b.hat} von={b.rechte.length} />)}
              {auf ? <Minus aria-hidden size={20} /> : <Plus aria-hidden size={20} />}
            </button>
            {auf && <div className="rolle-offen">
              <section>
                <h3>Darf</h3>
                {hatDavon === 0 && <p>Diese Rolle hat noch keine Rechte.</p>}
                <dl>
                  {teile.filter((b) => b.hat > 0).map((b) => (
                    <div key={b.name}>
                      <dt>{b.name}</dt>
                      <dd>{b.rechte.filter((x) => darf(r.key, x.key)).map((x) => <span key={x.key}><Check aria-hidden size={16} />{x.label}</span>)}</dd>
                    </div>
                  ))}
                </dl>
                <Link to={`/intern/verwaltung?reiter=permissions&rolle=${r.key}`}>Rechte ändern</Link>
              </section>
              <section>
              <h3>Angaben</h3>
              <Feld label="Name"><Input
                aria-label={`Beschriftung der Rolle ${r.key}`}
                defaultValue={r.label}
                onBlur={(e) => {
                  const wert = e.target.value.trim();
                  if (wert && wert !== r.label) aendern.mutate({ key: r.key, werte: { label: wert } });
                }}
              /></Feld>
              <Feld label="Wofür sie da ist"><Input
                aria-label={`Wofür ist die Rolle ${r.label} da?`}
                placeholder="Wofür ist diese Rolle da? (optional)"
                defaultValue={r.description ?? ""}
                onBlur={(e) => {
                  const wert = e.target.value.trim() || null;
                  if (wert !== r.description) aendern.mutate({ key: r.key, werte: { description: wert } });
                }}
              /></Feld>

              <div className="rollenschalter">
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
                    <span className="text-sm">Auf der Website nennen</span>
                  </label>
                  <Hilfe k="rolle_oeffentlich" />
                </div>
              </div>

              <Feld label="Höchstens so viele Personen, leer heißt beliebig">
                  <Input
                    type="number"
                    min={1}
                    className="kurz"
                    defaultValue={r.max_holders ?? ""}
                    onBlur={(e) => {
                      const wert = e.target.value ? Number(e.target.value) : null;
                      if (wert !== r.max_holders) aendern.mutate({ key: r.key, werte: { max_holders: wert } });
                    }}
                  />
              </Feld>
              {/* Ob eine Rolle weg darf, entscheidet die Datenbank und nennt den Grund. */}
              <button type="button" className="entfernen" onClick={() => setNachfrage(r)}><Trash2 aria-hidden size={18} />Rolle entfernen</button>
              </section>
            </div>}
          </>
          );
        }}
      </SortierbareListe>
      </div>

      <Sicherheitsfrage
        offen={!!nachfrage}
        onSchliessen={() => setNachfrage(null)}
        titel={`${nachfrage?.label} entfernen?`}
        bestaetigen="Entfernen"
        beschaeftigt={loeschen.isPending || !!nachfrage?.member_count}
        onBestaetigen={() => nachfrage && loeschen.mutate(nachfrage.key)}
      >
        {nachfrage && nachfrage.member_count > 0
          ? `An dieser Rolle ${nachfrage.member_count === 1 ? "hängt noch 1 Mitglied" : `hängen noch ${nachfrage.member_count} Mitglieder`}. Vergib unter „Mitglieder“ erst eine andere Rolle, dann lässt sie sich entfernen.`
          : "Die Rolle verschwindet samt ihren Berechtigungen. Niemand hat sie gerade, kein Mitglied ist betroffen."}
      </Sicherheitsfrage>
    </div>
  );
}
