import { useMemo, useState } from "react";
import { EINBLENDEN_SEITE } from "@/lib/einblenden";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle, CalendarDays, Loader2, MapPin, Package, Pencil, Plus, Trash2, Undo2, User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { SEITE } from "@/lib/layout";
import { Seitenkopf } from "@/components/intern/Seitenkopf";
import {
  frei, heuteIso, istUeberfaellig, STATUS, zeitraumText, ZUSTAND,
  type Ausleihe, type Gegenstand, type Zustand,
} from "@/hooks/useInventar";
import {
  aendereAusleihe, inventarSchluessel, ladeInventarTermine, legeAusleiheAn, loescheAusleihe, loescheGegenstand,
  speichereGegenstand, useGegenstaende, useOffeneAusleihen, type InventarTermin,
} from "@/daten/inventar";
import { useMitgliederverzeichnis } from "@/daten/mitglieder";
import { Feld } from "@/components/ui/feld";
import { Rueckfrage } from "@/components/ui/rueckfrage";

interface Mitglied { id: string; display_name: string }
type Termin = InventarTermin;

const KEINE = "__keine__";

/**
 * Das Inventar des Vereins: bei jedem Gegenstand, wer ihn gerade hat oder für
 * welche Veranstaltung er reserviert ist. Oben steht, was einen selbst betrifft,
 * und für die Verwaltung, was überfällig ist.
 */
export default function Inventar() {
  const { user, hasPermission } = useAuth();
  const verwalter = hasPermission("inventory.manage");
  const { data: gegenstaende = [], isLoading } = useGegenstaende();
  const { data: ausleihen = [] } = useOffeneAusleihen();

  const { data: verzeichnis } = useMitgliederverzeichnis();
  const mitglieder: Mitglied[] = useMemo(
    () => [...(verzeichnis ?? [])].sort((a, b) => a.display_name.localeCompare(b.display_name, "de")),
    [verzeichnis],
  );

  const { data: termine = [] } = useQuery({
    queryKey: inventarSchluessel.termine(),
    queryFn: ladeInventarTermine,
  });

  const [suche, setSuche] = useState("");
  const [kategorie, setKategorie] = useState<string | null>(null);
  const [bearbeiten, setBearbeiten] = useState<Partial<Gegenstand> | null>(null);
  const [reservieren, setReservieren] = useState<Gegenstand | null>(null);

  const nameVon = (id: string) => mitglieder.find((m) => m.id === id)?.display_name ?? "Mitglied";
  const terminVon = (id: string | null) => termine.find((t) => t.id === id);
  const gegenstandVon = (id: string) => gegenstaende.find((g) => g.id === id);

  const kategorien = [...new Set(gegenstaende.map((g) => g.category))].sort((a, b) => a.localeCompare(b, "de"));
  const heute = heuteIso();

  const gefiltert = useMemo(() => {
    const begriff = suche.trim().toLowerCase();
    return gegenstaende.filter((g) =>
      (!kategorie || g.category === kategorie) &&
      (!begriff || [g.name, g.description, g.location, g.category].some((t) => (t ?? "").toLowerCase().includes(begriff)))
    );
  }, [gegenstaende, suche, kategorie]);

  const meine = ausleihen.filter((a) => a.user_id === user?.id);
  const ueberfaellig = ausleihen.filter((a) => istUeberfaellig(a));

  return (
    <div className={SEITE}>
      <div className={EINBLENDEN_SEITE}>
        <Seitenkopf
          titel="Inventar"
          untertitel="Was uns gehört, wo es liegt und wer es gerade hat."
          aktion={verwalter && (
            <Button size="sm" onClick={() => setBearbeiten({ quantity: 1, condition: "good", category: kategorie ?? "" })}>
              <Plus size={15} className="mr-1" /> Gegenstand
            </Button>
          )}
        />

        {verwalter && ueberfaellig.length > 0 && (
          <section className="mb-6 rounded-lg border border-zustand-warnung-rand bg-zustand-warnung-flaeche p-4">
            <h2 className="text-sm font-semibold flex items-center gap-2 text-zustand-warnung">
              <AlertTriangle size={16} /> Überfällig ({ueberfaellig.length})
            </h2>
            <ul className="mt-2 space-y-1 text-sm">
              {ueberfaellig.map((a) => (
                <li key={a.id} className="text-zustand-warnung">
                  {a.quantity > 1 && `${a.quantity}× `}{gegenstandVon(a.item_id)?.name ?? "Gegenstand"} bei {nameVon(a.user_id)} –
                  zurück bis {zeitraumText({ from_date: a.until_date, until_date: a.until_date })}
                </li>
              ))}
            </ul>
          </section>
        )}

        {meine.length > 0 && (
          <section className="mb-6 rounded-lg border bg-card p-4">
            <h2 className="text-sm font-semibold mb-2">Bei mir oder für mich reserviert</h2>
            <ul className="divide-y">
              {meine.map((a) => (
                <AusleiheZeile
                  key={a.id}
                  ausleihe={a}
                  titel={`${a.quantity > 1 ? `${a.quantity}× ` : ""}${gegenstandVon(a.item_id)?.name ?? "Gegenstand"}`}
                  termin={terminVon(a.event_id)?.title}
                  darfAbsagen={a.status === "reserved"}
                  verwalter={verwalter}
                />
              ))}
            </ul>
          </section>
        )}

        {bearbeiten && (
          <GegenstandFormular
            gegenstand={bearbeiten}
            kategorien={kategorien}
            mitglieder={mitglieder}
            onFertig={() => setBearbeiten(null)}
          />
        )}

        <div className="flex flex-wrap items-center gap-2 mb-4">
          <Input
            value={suche}
            onChange={(e) => setSuche(e.target.value)}
            placeholder="Suchen …"
            aria-label="Inventar durchsuchen"
            className="h-9 w-56"
          />
          {kategorien.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => setKategorie(null)}
                aria-pressed={!kategorie}
                className={`text-xs px-2.5 py-1.5 rounded-md border ${!kategorie ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}
              >
                Alle
              </button>
              {kategorien.map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setKategorie(k === kategorie ? null : k)}
                  aria-pressed={kategorie === k}
                  className={`text-xs px-2.5 py-1.5 rounded-md border ${kategorie === k ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}
                >
                  {k}
                </button>
              ))}
            </>
          )}
        </div>

        {isLoading ? (
          <p className="py-12 text-center text-sm text-muted-foreground">Lade Inventar …</p>
        ) : gegenstaende.length === 0 ? (
          <div className="py-16 text-center border rounded-lg bg-card">
            <Package className="mx-auto mb-3 text-muted-foreground" size={30} />
            <p className="text-sm text-muted-foreground">
              {verwalter ? "Noch nichts eingetragen. Leg oben den ersten Gegenstand an." : "Die Inventarverwaltung hat noch nichts eingetragen."}
            </p>
          </div>
        ) : gefiltert.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Nichts gefunden.</p>
        ) : (
          <div className="space-y-6">
            {[...new Set(gefiltert.map((g) => g.category))].map((k) => (
              <section key={k}>
                <h2 className="font-serif text-lg font-semibold mb-2">{k}</h2>
                <ul className="grid gap-3 lg:grid-cols-2">
                  {gefiltert.filter((g) => g.category === k).map((g) => {
                    const offen = ausleihen.filter((a) => a.item_id === g.id);
                    const jetztFrei = frei(g, ausleihen, heute, heute);
                    return (
                      <li key={g.id} className="rounded-lg border bg-card p-4 space-y-2 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-medium break-words">{g.name}</p>
                            <p className="text-xs text-muted-foreground flex flex-wrap gap-x-3 gap-y-0.5 mt-0.5">
                              <span>{g.quantity} Stück · jetzt {jetztFrei} frei</span>
                              {g.location && <span className="inline-flex items-center gap-1"><MapPin size={11} />{g.location}</span>}
                              {g.owner_id && <span className="inline-flex items-center gap-1"><User size={11} />Leihgabe von {nameVon(g.owner_id)}</span>}
                            </p>
                          </div>
                          <span className={`text-xs px-2 py-0.5 rounded shrink-0 ${ZUSTAND[g.condition].farbe}`}>
                            {ZUSTAND[g.condition].label}
                          </span>
                        </div>
                        {g.description && <p className="text-sm text-muted-foreground break-words">{g.description}</p>}

                        {/* Die Verwaltung bekommt dieselben Ausleihen weiter
                            unten als Zeilen mit Knöpfen; hier standen sie sonst
                            ein zweites Mal. */}
                        {!verwalter && offen.length > 0 && (
                          <ul className="text-xs space-y-1 border-t pt-2">
                            {offen.map((a) => (
                              <li key={a.id} className={istUeberfaellig(a) ? "text-zustand-warnung" : "text-muted-foreground"}>
                                {STATUS[a.status]}{a.quantity > 1 && ` (${a.quantity}×)`}: {nameVon(a.user_id)}, {zeitraumText(a)}
                                {a.event_id && terminVon(a.event_id) && ` · ${terminVon(a.event_id)!.title}`}
                                {istUeberfaellig(a) && " · überfällig"}
                              </li>
                            ))}
                          </ul>
                        )}

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {g.condition !== "retired" && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setReservieren(reservieren?.id === g.id ? null : g)}
                              aria-expanded={reservieren?.id === g.id}
                              aria-label={`„${g.name}“ reservieren`}
                            >
                              <CalendarDays size={14} className="mr-1" /> Reservieren
                            </Button>
                          )}
                          {verwalter && (
                            <Button size="sm" variant="ghost" onClick={() => setBearbeiten(g)} aria-label={`„${g.name}“ bearbeiten`}>
                              <Pencil size={14} className="mr-1" /> Bearbeiten
                            </Button>
                          )}
                        </div>

                        {reservieren?.id === g.id && (
                          <ReservierenFormular
                            gegenstand={g}
                            ausleihen={ausleihen}
                            termine={termine}
                            mitglieder={verwalter ? mitglieder : []}
                            onFertig={() => setReservieren(null)}
                          />
                        )}

                        {verwalter && offen.length > 0 && (
                          <ul className="divide-y border-t">
                            {offen.map((a) => (
                              <AusleiheZeile
                                key={a.id}
                                ausleihe={a}
                                titel={nameVon(a.user_id)}
                                termin={terminVon(a.event_id)?.title}
                                darfAbsagen
                                verwalter
                              />
                            ))}
                          </ul>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** Eine Ausleihe mit den Knöpfen, die gerade passen. */
function AusleiheZeile({ ausleihe, titel, termin, darfAbsagen, verwalter }: {
  ausleihe: Ausleihe;
  titel: string;
  termin?: string;
  darfAbsagen: boolean;
  verwalter: boolean;
}) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [loeschenFragen, setLoeschenFragen] = useState(false);

  const aendern = useMutation({
    mutationFn: (patch: Partial<Ausleihe> | "loeschen") =>
      patch === "loeschen" ? loescheAusleihe(ausleihe.id) : aendereAusleihe(ausleihe.id, patch),
    onSuccess: () => qc.invalidateQueries({ queryKey: inventarSchluessel.alle }),
    onError: (err: Error) => toast({ title: "Nicht geändert", description: err.message, variant: "destructive" }),
  });

  return (
    <li className="py-2 flex flex-wrap items-center justify-between gap-2 text-sm">
      <span className="min-w-0">
        <span className="font-medium">{titel}</span>{" "}
        <span className="text-xs text-muted-foreground">
          {STATUS[ausleihe.status]} · {zeitraumText(ausleihe)}{termin && ` · ${termin}`}
        </span>
        {istUeberfaellig(ausleihe) && <span className="ml-2 text-xs text-zustand-warnung">überfällig</span>}
      </span>
      <span className="flex gap-1 shrink-0">
        {verwalter && ausleihe.status === "reserved" && (
          <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => aendern.mutate({ status: "handed_out" })}
            aria-label={`${titel}: ausgeben`}>
            Ausgeben
          </Button>
        )}
        {verwalter && ausleihe.status === "handed_out" && (
          <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => aendern.mutate({ status: "returned" })}
            aria-label={`${titel}: zurückgegeben`}>
            <Undo2 size={13} className="mr-1" /> Zurück
          </Button>
        )}
        {darfAbsagen && (ausleihe.status === "reserved" || verwalter) && (
          <Button
            size="icon"
            variant="ghost"
            className="h-7 w-7 text-muted-foreground hover:text-destructive"
            onClick={() => setLoeschenFragen(!loeschenFragen)}
            aria-expanded={loeschenFragen}
            aria-label={`${titel}: Reservierung löschen`}
          >
            <Trash2 size={13} />
          </Button>
        )}
      </span>
      {loeschenFragen && (
        <Rueckfrage
          className="basis-full border-t pt-2"
          frage={`Reservierung von „${titel}“ (${zeitraumText(ausleihe)}) löschen?`}
          beschaeftigt={aendern.isPending}
          onBestaetigen={() => { setLoeschenFragen(false); aendern.mutate("loeschen"); }}
          onAbbrechen={() => setLoeschenFragen(false)}
        />
      )}
    </li>
  );
}

function ReservierenFormular({ gegenstand, ausleihen, termine, mitglieder, onFertig }: {
  gegenstand: Gegenstand;
  ausleihen: Ausleihe[];
  termine: Termin[];
  /** Nur für die Verwaltung, um für jemand anderen zu reservieren; leer heißt für sich. */
  mitglieder: Mitglied[];
  onFertig: () => void;
}) {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const heute = heuteIso();
  const [termin, setTermin] = useState(KEINE);
  const [von, setVon] = useState(heute);
  const [bis, setBis] = useState(heute);
  const [anzahl, setAnzahl] = useState(1);
  const [fuer, setFuer] = useState(user?.id ?? "");

  const verfuegbar = von && bis && bis >= von ? frei(gegenstand, ausleihen, von, bis) : 0;

  const terminWaehlen = (id: string) => {
    setTermin(id);
    const t = termine.find((x) => x.id === id);
    if (t) {
      setVon(t.start_date.slice(0, 10));
      setBis((t.end_date ?? t.start_date).slice(0, 10));
    }
  };

  const speichern = useMutation({
    mutationFn: () =>
      legeAusleiheAn({
        item_id: gegenstand.id,
        user_id: fuer || user!.id,
        event_id: termin === KEINE ? null : termin,
        quantity: anzahl,
        from_date: von,
        until_date: bis,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: inventarSchluessel.alle });
      toast({ variant: "erfolg", title: "Reserviert", description: gegenstand.name });
      onFertig();
    },
    onError: (err: Error) => toast({ title: "Nicht reserviert", description: err.message, variant: "destructive" }),
  });

  return (
    <div className="space-y-3 rounded-md border bg-muted/30 p-3">
      <div>
        <Feld label="Für eine Veranstaltung" labelClassName="text-xs">
          <Select value={termin} onValueChange={terminWaehlen}>
            <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={KEINE}>Keine – Zeitraum selbst wählen</SelectItem>
              {termine.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.title} ({t.start_date.slice(8, 10)}.{t.start_date.slice(5, 7)}.)
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Feld>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <Feld label="Von" labelClassName="text-xs">
            <Input type="date" className="h-9" value={von} onChange={(e) => setVon(e.target.value)} />
          </Feld>
        </div>
        <div>
          <Feld label="Bis" labelClassName="text-xs">
            <Input type="date" className="h-9" value={bis} min={von} onChange={(e) => setBis(e.target.value)} />
          </Feld>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 items-end">
        <div>
          <Feld label="Anzahl" labelClassName="text-xs">
            <Input
              type="number"
              className="h-9"
              min={1}
              max={Math.max(1, verfuegbar)}
              value={anzahl}
              onChange={(e) => setAnzahl(Math.max(1, Number(e.target.value) || 1))}
            />
          </Feld>
        </div>
        <p className={`text-xs pb-2 ${verfuegbar < anzahl ? "text-destructive" : "text-muted-foreground"}`}>
          Im Zeitraum frei: {verfuegbar} von {gegenstand.quantity}
        </p>
      </div>
      {mitglieder.length > 0 && (
        <div>
          <Feld label="Für" labelClassName="text-xs">
            <Select value={fuer} onValueChange={setFuer}>
              <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                {mitglieder.map((m) => <SelectItem key={m.id} value={m.id}>{m.display_name}</SelectItem>)}
              </SelectContent>
            </Select>
          </Feld>
        </div>
      )}
      <div className="flex gap-2">
        <Button size="sm" onClick={() => speichern.mutate()} disabled={!von || !bis || bis < von || anzahl > verfuegbar || speichern.isPending}>
          {speichern.isPending && <Loader2 size={14} className="mr-1 animate-spin" />} Reservieren
        </Button>
        <Button size="sm" variant="outline" onClick={onFertig}>Abbrechen</Button>
      </div>
    </div>
  );
}

function GegenstandFormular({ gegenstand, kategorien, mitglieder, onFertig }: {
  gegenstand: Partial<Gegenstand>;
  kategorien: string[];
  mitglieder: Mitglied[];
  onFertig: () => void;
}) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [werte, setWerte] = useState<Partial<Gegenstand>>(gegenstand);
  const [loeschenFragen, setLoeschenFragen] = useState(false);
  const setze = (patch: Partial<Gegenstand>) => setWerte((w) => ({ ...w, ...patch }));

  const speichern = useMutation({
    mutationFn: async () => {
      const daten = {
        name: (werte.name ?? "").trim(),
        category: (werte.category ?? "").trim() || "Sonstiges",
        description: werte.description?.trim() || null,
        quantity: Math.max(0, Number(werte.quantity) || 0),
        location: werte.location?.trim() || null,
        condition: werte.condition ?? "good",
        owner_id: werte.owner_id || null,
        note: werte.note?.trim() || null,
      };
      await speichereGegenstand(daten, werte.id);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: inventarSchluessel.alle });
      toast({ variant: "erfolg", title: "Gespeichert" });
      onFertig();
    },
    onError: (err: Error) => toast({ title: "Nicht gespeichert", description: err.message, variant: "destructive" }),
  });

  const loeschen = useMutation({
    mutationFn: async () => {
      if (!werte.id) throw new Error("Der Gegenstand ist noch nicht gespeichert.");
      await loescheGegenstand(werte.id);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: inventarSchluessel.alle });
      onFertig();
    },
    onError: (err: Error) => toast({ title: "Nicht gelöscht", description: err.message, variant: "destructive" }),
  });

  return (
    <section className="mb-6 rounded-lg border bg-card p-4 space-y-3">
      <h2 className="text-sm font-semibold">{werte.id ? "Gegenstand bearbeiten" : "Neuer Gegenstand"}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Feld label="Bezeichnung" labelClassName="text-xs">
            <Input className="h-9" value={werte.name ?? ""} onChange={(e) => setze({ name: e.target.value })} placeholder="z. B. Speichenradzelt 5 m" />
          </Feld>
        </div>
        <div>
          <Feld label="Kategorie" labelClassName="text-xs">
            <Input
              className="h-9"
              list="inventar-kategorien"
              value={werte.category ?? ""}
              onChange={(e) => setze({ category: e.target.value })}
              placeholder="z. B. Zelte, Lagerausstattung, Leihgewandung"
            />
          </Feld>
          <datalist id="inventar-kategorien">
            {kategorien.map((k) => <option key={k} value={k} />)}
          </datalist>
        </div>
        <div>
          <Feld label="Anzahl" labelClassName="text-xs">
            <Input className="h-9" type="number" min={0} value={werte.quantity ?? 1} onChange={(e) => setze({ quantity: Number(e.target.value) })} />
          </Feld>
        </div>
        <div>
          <Feld label="Lagerort" labelClassName="text-xs">
            <Input className="h-9" value={werte.location ?? ""} onChange={(e) => setze({ location: e.target.value })} placeholder="z. B. Lagerraum, Regal 3" />
          </Feld>
        </div>
        <div>
          <Feld label="Zustand" labelClassName="text-xs">
            <Select value={werte.condition ?? "good"} onValueChange={(v) => setze({ condition: v as Zustand })}>
              <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                {(Object.keys(ZUSTAND) as Zustand[]).map((z) => <SelectItem key={z} value={z}>{ZUSTAND[z].label}</SelectItem>)}
              </SelectContent>
            </Select>
          </Feld>
        </div>
        <div>
          <Feld label="Leihgabe von" labelClassName="text-xs">
            <Select value={werte.owner_id ?? KEINE} onValueChange={(v) => setze({ owner_id: v === KEINE ? null : v })}>
              <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={KEINE}>Gehört uns gemeinsam</SelectItem>
                {mitglieder.map((m) => <SelectItem key={m.id} value={m.id}>{m.display_name}</SelectItem>)}
              </SelectContent>
            </Select>
          </Feld>
        </div>
        <div className="sm:col-span-2">
          <Feld label="Beschreibung (optional)" labelClassName="text-xs">
            <Input className="h-9" value={werte.description ?? ""} onChange={(e) => setze({ description: e.target.value })} />
          </Feld>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => speichern.mutate()} disabled={!(werte.name ?? "").trim() || speichern.isPending}>
          {speichern.isPending && <Loader2 size={14} className="mr-1 animate-spin" />} Speichern
        </Button>
        <Button size="sm" variant="outline" onClick={onFertig}>Abbrechen</Button>
        {werte.id && (
          <Button
            size="sm"
            variant="ghost"
            className="ml-auto text-destructive"
            aria-expanded={loeschenFragen}
            onClick={() => setLoeschenFragen(!loeschenFragen)}
          >
            <Trash2 size={14} className="mr-1" /> Löschen
          </Button>
        )}
      </div>
      {werte.id && loeschenFragen && (
        <Rueckfrage
          className="border-t pt-3"
          frage={`„${gegenstand.name ?? werte.name}“ samt allen Reservierungen löschen?`}
          hinweis="„Ausgesondert“ markieren behält den Verlauf."
          beschaeftigt={loeschen.isPending}
          onBestaetigen={() => { setLoeschenFragen(false); loeschen.mutate(); }}
          onAbbrechen={() => setLoeschenFragen(false)}
        />
      )}
    </section>
  );
}
