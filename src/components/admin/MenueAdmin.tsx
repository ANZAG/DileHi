import { useEffect, useId, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DragDropContext, Draggable, Droppable, type DraggableProvided, type DropResult } from "@hello-pangea/dnd";
import { ChevronDown, ChevronUp, Plus, Trash2, Eye, EyeOff, CornerDownRight, GripVertical, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  aendereMenuepunkt, ladeMenuezeilen, legeMenuepunktAn, loescheMenuepunkt, websiteSchluessel,
} from "@/daten/website";
import { aendereEinstellungen, einstellungSchluessel, useEinstellungen } from "@/daten/einstellungen";
import type { TablesUpdate } from "@/integrations/supabase/types";
import { useToast } from "@/hooks/use-toast";
import { useWoerter } from "@/hooks/useBranding";
import { einsetzen } from "@/lib/organisationsform";
import { ladeSeiten, type SitePage } from "@/daten/seiten";
import type { MenuBereich } from "@/hooks/useSiteMenu";
import { Feld } from "@/components/ui/feld";
import { Rueckfrage } from "@/components/ui/rueckfrage";
import { useWegklappen, Wegklappen } from "@/components/ui/wegklappen";

interface Eintrag {
  id: string;
  label: string;
  page_id: string | null;
  href: string | null;
  parent_id: string | null;
  sort_order: number;
  is_visible: boolean;
  opens_new: boolean;
  area: MenuBereich | null;
}

/**
 * Wohin ein Menüpunkt führt. Beide Eingaben bleiben erhalten, solange das
 * Formular offen ist – wer zwischen „Seite“ und „Eigene Adresse“ hin- und
 * herschaltet, verliert nichts.
 */
interface Ziel {
  art: "seite" | "adresse";
  seiteId: string;
  adresse: string;
}

const LEERES_ZIEL: Ziel = { art: "seite", seiteId: "", adresse: "" };

function zielVon(e: Eintrag): Ziel {
  return e.page_id
    ? { art: "seite", seiteId: e.page_id, adresse: "" }
    : { art: "adresse", seiteId: "", adresse: e.href ?? "" };
}

function zielVollstaendig(z: Ziel): boolean {
  return z.art === "seite" ? !!z.seiteId : !!z.adresse.trim();
}

/** Ein Eintrag zeigt entweder auf eine Seite oder auf eine freie Adresse – die Prüfbedingung in der Datenbank lässt nichts anderes zu. */
function zielSpalten(z: Ziel): { page_id: string | null; href: string | null } {
  return z.art === "seite"
    ? { page_id: z.seiteId, href: null }
    : { page_id: null, href: z.adresse.trim() };
}

/**
 * Die beiden Listen, die eine Vereinsseite braucht. Mehr Bereiche wären
 * schnell hinzugefügt, aber jeder weitere ist eine Entscheidung, die der
 * Siteadmin treffen muss – und der Fußbereich hat nun einmal zwei Spalten.
 */
const BEREICHE: {
  id: MenuBereich;
  reiter: string;
  hinweis: string;
  /** Spalte in app_settings, in der die Überschrift im Fußbereich steht. */
  spalte: "footer_navigation_label" | "footer_legal_label";
  ueberschriftHinweis: string;
  /** Untermenüs ergeben nur oben Sinn – der Fußbereich stellt alles flach dar. */
  untermenues: boolean;
}[] = [
  {
    id: "header",
    reiter: "Kopfzeile",
    hinweis: "Die Punkte oben auf der Seite. Eine Ebene Untermenü ist möglich. Dieselben Punkte stehen im Fußbereich noch einmal als Spalte.",
    spalte: "footer_navigation_label",
    ueberschriftHinweis: "Überschrift dieser Spalte im Fußbereich",
    untermenues: true,
  },
  {
    id: "footer_legal",
    reiter: "Fußbereich: Rechtliches",
    hinweis: "Die rechte Spalte unten. Impressum und Datenschutz gehören hierhin; {satzung} oder eine Barrierefreiheitserklärung können dazukommen.",
    spalte: "footer_legal_label",
    ueberschriftHinweis: "Überschrift dieser Spalte im Fußbereich",
    untermenues: false,
  },
];

/**
 * Pflege der Menüs der öffentlichen Seite (Kopfzeile und Fußbereich).
 *
 * Umsortieren geht durch Ziehen am Griff und mit den Pfeilen. Die Pfeile
 * bleiben, weil sie mit der Tastatur und auf dem kleinen Handy-Bildschirm
 * verlässlicher sind; gezogen wird nur innerhalb derselben Ebene.
 */
/** Ablage der Punkte oberster Ebene; die Unterpunkte liegen in einer Ablage mit der Kennung ihres Oberpunkts. */
const OBEN = "oben";

export default function MenueAdmin() {
  const { toast } = useToast();
  // Die Beispiele im Hinweistext tragen Platzhalter: „{satzung}“ heisst bei
  // einer Interessengemeinschaft „Absprachen“.
  const woerter = useWoerter();
  const queryClient = useQueryClient();
  const [bereich, setBereich] = useState<MenuBereich>("header");
  const [neuOffen, setNeuOffen] = useState(false);
  const [neuLabel, setNeuLabel] = useState("");
  const [neuZiel, setNeuZiel] = useState<Ziel>(LEERES_ZIEL);
  const [neuUnter, setNeuUnter] = useState("");

  const aktiv = BEREICHE.find((b) => b.id === bereich) ?? BEREICHE[0];

  const { data: alle = [], isLoading } = useQuery({
    queryKey: websiteSchluessel.menuezeilen(),
    // Der Bereich ist in der Datenbank Text mit festem Wertevorrat.
    queryFn: async (): Promise<Eintrag[]> =>
      (await ladeMenuezeilen()).map((e) => ({ ...e, area: e.area as MenuBereich })),
  });

  const { data: seiten = [] } = useQuery({ queryKey: websiteSchluessel.seiten(), queryFn: ladeSeiten });

  // Fehlt die Spalte noch (Migration nicht eingespielt), zählt alles zur
  // Kopfzeile.
  const eintraege = alle.filter((e) => (e.area ?? "header") === bereich);

  // Die Zeilen der Verwaltung und das fertige Menü der Seite.
  const frisch = () => queryClient.invalidateQueries({ queryKey: websiteSchluessel.menue() });

  const aendern = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: TablesUpdate<"site_menu"> }) => aendereMenuepunkt(id, patch),
    onSuccess: frisch,
    onError: (err: Error) => toast({ title: "Ging nicht", description: err.message, variant: "destructive" }),
  });

  const anlegen = useMutation({
    mutationFn: async () => {
      const oben = eintraege.filter((e) => !e.parent_id);
      await legeMenuepunktAn({
        label: neuLabel.trim(),
        ...zielSpalten(neuZiel),
        parent_id: aktiv.untermenues ? neuUnter || null : null,
        area: bereich,
        sort_order: (oben[oben.length - 1]?.sort_order ?? 0) + 10,
      });
    },
    onSuccess: () => {
      setNeuOffen(false);
      setNeuLabel("");
      setNeuZiel(LEERES_ZIEL);
      setNeuUnter("");
      frisch();
    },
    onError: (err: Error) =>
      toast({ title: "Nicht angelegt", description: err.message, variant: "destructive" }),
  });

  const { wegklappen, istWeg } = useWegklappen();
  const entfernen = useMutation({
    mutationFn: loescheMenuepunkt,
    onSuccess: (_, id) => wegklappen(id, frisch),
    onError: (err: Error) => toast({ title: "Nicht entfernt", description: err.message, variant: "destructive" }),
  });

  /** Tauscht die Reihenfolge mit dem Nachbarn – nur innerhalb derselben Ebene. */
  const verschieben = (eintrag: Eintrag, richtung: -1 | 1) => {
    const geschwister = eintraege
      .filter((e) => e.parent_id === eintrag.parent_id)
      .sort((a, b) => a.sort_order - b.sort_order);
    const i = geschwister.findIndex((e) => e.id === eintrag.id);
    const nachbar = geschwister[i + richtung];
    if (!nachbar) return;
    aendern.mutate({ id: eintrag.id, patch: { sort_order: nachbar.sort_order } });
    aendern.mutate({ id: nachbar.id, patch: { sort_order: eintrag.sort_order } });
  };

  const umsortieren = useMutation({
    mutationFn: (reihe: Eintrag[]) =>
      Promise.all(
        reihe
          .map((e, i) => ({ e, platz: (i + 1) * 10 }))
          .filter(({ e, platz }) => e.sort_order !== platz)
          .map(({ e, platz }) => aendereMenuepunkt(e.id, { sort_order: platz })),
      ),
    onSettled: frisch,
    onError: (err: Error) => toast({ title: "Reihenfolge nicht gespeichert", description: err.message, variant: "destructive" }),
  });

  const geschwisterVon = (elternId: string | null) =>
    eintraege.filter((e) => (e.parent_id ?? null) === elternId).sort((a, b) => a.sort_order - b.sort_order);

  const abgelegt = ({ source, destination }: DropResult) => {
    if (!destination || destination.droppableId !== source.droppableId || destination.index === source.index) return;
    const reihe = geschwisterVon(source.droppableId === OBEN ? null : source.droppableId);
    const [gezogen] = reihe.splice(source.index, 1);
    reihe.splice(destination.index, 0, gezogen);
    // Gleich in der neuen Reihenfolge zeigen: Sonst springt die Zeile nach dem
    // Loslassen an ihren alten Platz zurück, bis die Datenbank geantwortet hat.
    const platz = new Map(reihe.map((e, i) => [e.id, (i + 1) * 10]));
    queryClient.setQueryData<Eintrag[]>(websiteSchluessel.menuezeilen(), (alt) =>
      alt?.map((e) => (platz.has(e.id) ? { ...e, sort_order: platz.get(e.id)! } : e)),
    );
    umsortieren.mutate(reihe);
  };

  const zielText = (e: Eintrag) => {
    if (e.href) return e.href;
    const seite = seiten.find((s: SitePage) => s.id === e.page_id);
    return seite ? `/${seite.slug}` : "– Seite gelöscht, der Punkt führt ins Leere –";
  };

  const oben = eintraege.filter((e) => !e.parent_id).sort((a, b) => a.sort_order - b.sort_order);

  const reiterWechseln = (id: MenuBereich) => {
    setBereich(id);
    // Ein halb ausgefülltes Formular für die andere Liste stehen zu lassen,
    // legt den Eintrag am Ende im falschen Bereich an.
    setNeuOffen(false);
    setNeuUnter("");
  };

  return (
    <div>
      <div className="mb-4">
        <h2 className="font-serif text-lg font-semibold">Menü</h2>
        <p className="text-sm text-muted-foreground">
          Was in der Kopfzeile und unten im Fußbereich steht. Eine neue Seite erscheint erst im Menü, wenn du sie hier einträgst.
        </p>
      </div>

      {/* Gleiche Reiter wie in der Verwaltung darüber – zwei Listen, eine
          Bedienung. */}
      <div className="mb-4 flex flex-wrap gap-1 border-b">
        {BEREICHE.map((b) => (
          <button
            key={b.id}
            type="button"
            onClick={() => reiterWechseln(b.id)}
            aria-current={b.id === bereich ? "true" : undefined}
            className={`px-3 py-2 text-sm font-medium -mb-px border-b-2 transition-colors ${
              b.id === bereich
                ? "border-primary text-foreground font-semibold"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {b.reiter}
          </button>
        ))}
      </div>

      <FussUeberschrift spalte={aktiv.spalte} hinweis={aktiv.ueberschriftHinweis} />

      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <p className="text-sm text-muted-foreground max-w-prose">{einsetzen(aktiv.hinweis, woerter)}</p>
        {!neuOffen && (
          <Button size="sm" onClick={() => setNeuOffen(true)}>
            <Plus size={15} className="mr-1" /> Punkt hinzufügen
          </Button>
        )}
      </div>

      {neuOffen && (
        <div className="rounded-lg border bg-card p-4 mb-4 space-y-3">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="menue-label" className="text-sm">Beschriftung</Label>
              <Input
                id="menue-label" value={neuLabel} autoFocus
                onChange={(e) => setNeuLabel(e.target.value)}
                placeholder="z. B. Über uns"
              />
            </div>
            <ZielWahl ziel={neuZiel} seiten={seiten} onChange={setNeuZiel} />
          </div>
          {aktiv.untermenues && (
            <div>
              <Feld label="Untermenü von (optional)" labelClassName="text-sm">
                <Select value={neuUnter} onValueChange={setNeuUnter}>
                  <SelectTrigger><SelectValue placeholder="Nichts, eigener Punkt" /></SelectTrigger>
                  <SelectContent>
                    {oben.map((e) => (
                      <SelectItem key={e.id} value={e.id}>{e.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Feld>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setNeuOffen(false)}>Abbrechen</Button>
            <Button
              disabled={!neuLabel.trim() || !zielVollstaendig(neuZiel) || anlegen.isPending}
              onClick={() => anlegen.mutate()}
            >
              Hinzufügen
            </Button>
          </div>
        </div>
      )}

      {isLoading ? (
        <p className="py-8 text-center text-sm text-muted-foreground">Lade Menü …</p>
      ) : oben.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Noch kein eigener Menüpunkt. Bis du einen anlegst, zeigt die Website ein vorgegebenes Menü.
        </p>
      ) : (
        <DragDropContext onDragEnd={abgelegt}>
          <Droppable droppableId={OBEN} type={OBEN}>
            {(ablage) => (
              <ul ref={ablage.innerRef} {...ablage.droppableProps} className="divide-y rounded-lg border bg-card">
                {oben.map((e, i) => {
                  const kinder = geschwisterVon(e.id);
                  return (
                    <Draggable key={e.id} draggableId={e.id} index={i}>
                      {(ziehen, stand) => (
                        <MenueZeile
                          eintrag={e} ziel={zielText(e)} seiten={seiten}
                          ziehen={ziehen} gezogen={stand.isDragging}
                          kannHoch={i > 0}
                          kannRunter={i < oben.length - 1}
                          onHoch={() => verschieben(e, -1)}
                          onRunter={() => verschieben(e, 1)}
                          onSichtbar={() => aendern.mutate({ id: e.id, patch: { is_visible: !e.is_visible } })}
                          onSpeichern={(patch) => aendern.mutateAsync({ id: e.id, patch })}
                          weg={istWeg(e.id)}
                          onEntfernen={() => entfernen.mutate(e.id)}
                        >
                          {kinder.length > 0 && (
                            // Jede Ebene ist eine eigene Ablage: Ein Unterpunkt
                            // bleibt unter seinem Oberpunkt.
                            <Droppable droppableId={e.id} type={e.id}>
                              {(unterAblage) => (
                                <ul ref={unterAblage.innerRef} {...unterAblage.droppableProps} className="divide-y border-t">
                                  {kinder.map((k, j) => (
                                    <Draggable key={k.id} draggableId={k.id} index={j}>
                                      {(unterZiehen, unterStand) => (
                                        <MenueZeile
                                          eintrag={k} ziel={zielText(k)} seiten={seiten} untergeordnet
                                          ziehen={unterZiehen} gezogen={unterStand.isDragging}
                                          kannHoch={j > 0}
                                          kannRunter={j < kinder.length - 1}
                                          onHoch={() => verschieben(k, -1)}
                                          onRunter={() => verschieben(k, 1)}
                                          onSichtbar={() => aendern.mutate({ id: k.id, patch: { is_visible: !k.is_visible } })}
                                          onSpeichern={(patch) => aendern.mutateAsync({ id: k.id, patch })}
                                          weg={istWeg(k.id)}
                                          onEntfernen={() => entfernen.mutate(k.id)}
                                        />
                                      )}
                                    </Draggable>
                                  ))}
                                  {unterAblage.placeholder}
                                </ul>
                              )}
                            </Droppable>
                          )}
                        </MenueZeile>
                      )}
                    </Draggable>
                  );
                })}
                {ablage.placeholder}
              </ul>
            )}
          </Droppable>
        </DragDropContext>
      )}
    </div>
  );
}

/**
 * Die Überschrift der Fußspalte.
 *
 * Sie steht in app_settings und nicht in site_menu – die Spalte gibt es auch
 * dann, wenn kein Eintrag darin liegt. Trotzdem gehört das Feld hierher und
 * nicht ins Erscheinungsbild: Wer die Liste umbenennt, sucht sie dort, wo er
 * ihre Einträge pflegt.
 */
function FussUeberschrift({ spalte, hinweis }: {
  spalte: "footer_navigation_label" | "footer_legal_label";
  hinweis: string;
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [wert, setWert] = useState("");

  const { data } = useEinstellungen();

  const gespeichert = data?.[spalte] ?? "";
  useEffect(() => setWert(gespeichert), [gespeichert, spalte]);

  const speichern = useMutation({
    mutationFn: () => {
      const text = wert.trim();
      return aendereEinstellungen(
        spalte === "footer_navigation_label" ? { footer_navigation_label: text } : { footer_legal_label: text },
      );
    },
    onSuccess: () => {
      toast({ variant: "erfolg", title: "Gespeichert" });
      queryClient.invalidateQueries({ queryKey: einstellungSchluessel.vereinsangaben() });
      queryClient.invalidateQueries({ queryKey: einstellungSchluessel.erscheinungsbild() });
    },
    onError: (err: Error) =>
      toast({ title: "Nicht gespeichert", description: err.message, variant: "destructive" }),
  });

  return (
    <div className="rounded-lg border bg-muted/30 p-3 mb-4 flex flex-wrap items-end gap-3">
      <div className="min-w-[14rem] flex-1">
        <Label htmlFor={`fuss-${spalte}`} className="text-sm">{hinweis}</Label>
        <Input
          id={`fuss-${spalte}`}
          value={wert}
          onChange={(e) => setWert(e.target.value)}
          placeholder="z. B. Navigation"
        />
      </div>
      <Button
        variant="outline" size="sm"
        disabled={!wert.trim() || wert.trim() === gespeichert || speichern.isPending}
        onClick={() => speichern.mutate()}
      >
        Übernehmen
      </Button>
    </div>
  );
}

/**
 * Ziel eines Menüpunkts: eine Seite aus der Liste oder eine eigene Adresse.
 * Sichtbar ist nur das Feld der gewählten Art.
 */
function ZielWahl({ ziel, seiten, onChange }: {
  ziel: Ziel;
  seiten: SitePage[];
  onChange: (ziel: Ziel) => void;
}) {
  const name = useId();
  const arten: { art: Ziel["art"]; text: string }[] = [
    { art: "seite", text: "Seite" },
    { art: "adresse", text: "Eigene Adresse" },
  ];
  return (
    <fieldset className="space-y-1.5">
      <legend className="text-sm font-medium leading-none mb-1.5">Ziel</legend>
      <div className="inline-flex rounded-md border p-0.5 bg-muted/40">
        {arten.map((a) => (
          <label
            key={a.art}
            className={`cursor-pointer rounded px-3 py-1 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring ${
              ziel.art === a.art ? "bg-background shadow-sm font-medium" : "text-muted-foreground"
            }`}
          >
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={ziel.art === a.art}
              onChange={() => onChange({ ...ziel, art: a.art })}
            />
            {a.text}
          </label>
        ))}
      </div>
      {ziel.art === "seite" ? (
        <Select value={ziel.seiteId} onValueChange={(seiteId) => onChange({ ...ziel, seiteId })}>
          <SelectTrigger aria-label="Seite"><SelectValue placeholder="Seite wählen" /></SelectTrigger>
          <SelectContent>
            {seiten.map((s) => (
              <SelectItem key={s.id} value={s.id}>{s.title}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <Input
          aria-label="Eigene Adresse"
          value={ziel.adresse}
          onChange={(e) => onChange({ ...ziel, adresse: e.target.value })}
          placeholder="z. B. /kontakt oder https://…"
        />
      )}
    </fieldset>
  );
}

/** Ändert Beschriftung und Ziel eines Menüpunkts; seine Stelle im Menü bleibt. */
function MenueBearbeiten({ eintrag, seiten, onSpeichern, onFertig }: {
  eintrag: Eintrag;
  seiten: SitePage[];
  onSpeichern: (patch: TablesUpdate<"site_menu">) => Promise<void>;
  onFertig: () => void;
}) {
  const [label, setLabel] = useState(eintrag.label);
  const [ziel, setZiel] = useState<Ziel>(() => zielVon(eintrag));
  const [laeuft, setLaeuft] = useState(false);
  const labelId = useId();

  const speichern = async () => {
    setLaeuft(true);
    try {
      await onSpeichern({ label: label.trim(), ...zielSpalten(ziel) });
      onFertig();
    } catch {
      // Die Meldung zeigt die Mutation selbst; das Formular bleibt offen.
    } finally {
      setLaeuft(false);
    }
  };

  return (
    <form
      className="border-t bg-muted/20 p-3 space-y-3"
      aria-label={`„${eintrag.label}“ bearbeiten`}
      onSubmit={(e) => { e.preventDefault(); speichern(); }}
      onKeyDown={(e) => {
        // Escape in der aufgeklappten Seitenauswahl schließt nur die Auswahl;
        // sie hängt außerhalb des Formulars im Dokument.
        if (e.key === "Escape" && e.currentTarget.contains(e.target as Node)) onFertig();
      }}
    >
      <div className="grid sm:grid-cols-2 gap-3">
        <div>
          <Label htmlFor={labelId} className="text-sm">Beschriftung</Label>
          <Input id={labelId} value={label} autoFocus onChange={(e) => setLabel(e.target.value)} />
        </div>
        <ZielWahl ziel={ziel} seiten={seiten} onChange={setZiel} />
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onFertig}>Abbrechen</Button>
        <Button type="submit" disabled={!label.trim() || !zielVollstaendig(ziel) || laeuft}>
          {laeuft ? "Wird gespeichert …" : "Speichern"}
        </Button>
      </div>
    </form>
  );
}

function MenueZeile({
  eintrag, ziel, seiten, untergeordnet, weg, ziehen, gezogen, kannHoch, kannRunter, onHoch, onRunter, onSichtbar, onSpeichern, onEntfernen, children,
}: {
  eintrag: Eintrag;
  /** Griff und Hülle zum Ziehen, vom umgebenden `Draggable`. */
  ziehen: DraggableProvided;
  /** Gesetzt, solange die Zeile gezogen wird: Sie hebt sich dann ab. */
  gezogen: boolean;
  /** Unterpunkte, die mit der Zeile zusammen wandern. */
  children?: React.ReactNode;
  /** Gesetzt, sobald der Eintrag entfernt ist. */
  weg: boolean;
  ziel: string;
  seiten: SitePage[];
  untergeordnet?: boolean;
  kannHoch: boolean;
  kannRunter: boolean;
  onHoch: () => void;
  onRunter: () => void;
  onSichtbar: () => void;
  onSpeichern: (patch: TablesUpdate<"site_menu">) => Promise<void>;
  onEntfernen: () => void;
}) {
  const [offen, setOffen] = useState<"bearbeiten" | "entfernen" | null>(null);
  const umschalten = (was: "bearbeiten" | "entfernen") => setOffen(offen === was ? null : was);
  return (
    <Wegklappen
      als="li"
      weg={weg}
      ref={ziehen.innerRef}
      {...ziehen.draggableProps}
      className={gezogen ? "rounded-md bg-card shadow-lg ring-1 ring-border" : undefined}
    >
      {/* Auf schmalen Bildschirmen rutschen die Knöpfe unter den Text, statt
          ihn auf zwei Zeichen zusammenzuquetschen. Blass ist nur die Zeile
          selbst, nicht das aufgeklappte Formular darunter. */}
      <div className={`flex flex-wrap items-center gap-2 p-3 ${eintrag.is_visible ? "" : "opacity-50"}`}>
        <span className="flex min-w-0 flex-1 basis-full items-center gap-1 sm:basis-auto">
          {/* Für Tastatur und Vorlesesoftware sind die Pfeile da; der Griff
              wäre nur ein zweiter Halt für dasselbe. */}
          <span
            {...ziehen.dragHandleProps}
            tabIndex={-1}
            aria-hidden="true"
            title="Zum Sortieren ziehen"
            className="-ml-1 shrink-0 cursor-grab touch-none p-1 text-muted-foreground/50 hover:text-muted-foreground active:cursor-grabbing"
          >
            <GripVertical size={16} />
          </span>
          {untergeordnet && <CornerDownRight size={14} className="text-muted-foreground ml-3 shrink-0" />}
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-1.5">
              <span className="font-medium text-sm break-words">{eintrag.label}</span>
              {/* Blasse Schrift allein sagt nicht, warum die Zeile blass ist. */}
              {!eintrag.is_visible && (
                <span className="text-xs px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground">
                  Ausgeblendet
                </span>
              )}
            </span>
            <span className="block text-xs text-muted-foreground break-all">{ziel}</span>
          </span>
        </span>

        {/* Ohne den Namen des Punktes hiesse jeder Knopf der Liste gleich. */}
        <Button
          variant="ghost" size="icon" disabled={!kannHoch}
          aria-label={`„${eintrag.label}“ nach oben`} title="Nach oben"
          onClick={onHoch}
        >
          <ChevronUp size={15} />
        </Button>
        <Button
          variant="ghost" size="icon" disabled={!kannRunter}
          aria-label={`„${eintrag.label}“ nach unten`} title="Nach unten"
          onClick={onRunter}
        >
          <ChevronDown size={15} />
        </Button>
        <Button
          variant="ghost" size="icon"
          aria-label={`„${eintrag.label}“ ${eintrag.is_visible ? "ausblenden" : "einblenden"}`}
          title={eintrag.is_visible ? "Ausblenden" : "Einblenden"}
          onClick={onSichtbar}
        >
          {eintrag.is_visible ? <Eye size={15} /> : <EyeOff size={15} />}
        </Button>
        <Button
          variant="ghost" size="icon"
          aria-label={`„${eintrag.label}“ bearbeiten`} title="Beschriftung und Ziel ändern"
          aria-expanded={offen === "bearbeiten"}
          onClick={() => umschalten("bearbeiten")}
        >
          <Pencil size={15} />
        </Button>
        <Button
          variant="ghost" size="icon"
          aria-label={`„${eintrag.label}“ entfernen`} title="Entfernen"
          aria-expanded={offen === "entfernen"}
          onClick={() => umschalten("entfernen")}
        >
          <Trash2 size={15} className="text-destructive" />
        </Button>
      </div>
      {offen === "bearbeiten" && (
        <MenueBearbeiten eintrag={eintrag} seiten={seiten} onSpeichern={onSpeichern} onFertig={() => setOffen(null)} />
      )}
      {offen === "entfernen" && (
        <Rueckfrage
          className="border-t p-3"
          frage={`Menüpunkt „${eintrag.label}“ entfernen?`}
          bestaetigen="Ja, entfernen"
          onBestaetigen={() => { setOffen(null); onEntfernen(); }}
          onAbbrechen={() => setOffen(null)}
        />
      )}
      {children}
    </Wegklappen>
  );
}
