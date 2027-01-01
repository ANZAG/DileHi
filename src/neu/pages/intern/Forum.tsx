import { Link, useSearchParams } from "react-router-dom";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { EINBLENDEN_SEITE } from "@/lib/einblenden";
import {
  MessageSquare, Megaphone, CalendarDays, Wrench, BookOpen,
  Users, Lightbulb, Shield, Swords, Target, Hammer, Tent, Coins, ChevronRight, FolderPlus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { forumSchluessel, istUngelesen, ladeLesestand, ladeRubriken, ladeUngeleseneThemen, speichereRubrik } from "@/daten/forum";
import { Themenzeile, useLaufendeThemen, useNamen } from "@/neu/components/Themen";
import { SEITE } from "@/lib/layout";
import { Seitenkopf } from "@/neu/components/intern/Seitenkopf";

/**
 * Auswählbare Symbole für Rubriken. Eine feste Liste statt `import * as Icons`,
 * weil der Sternchen-Import die ganze Icon-Bibliothek ins Bundle zieht.
 */
const ICONS: Record<string, React.ElementType> = {
  MessageSquare, Megaphone, CalendarDays, Wrench, BookOpen,
  Users, Lightbulb, Shield, Swords, Target, Hammer, Tent, Coins,
};

const iconFor = (name: string) => ICONS[name] ?? MessageSquare;

export default function Forum() {
  const { user, hasPermission } = useAuth();
  const canManage = hasPermission("forum.categories_manage");
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: categories = [], isLoading } = useQuery({
    queryKey: forumSchluessel.rubriken(),
    queryFn: ladeRubriken,
  });

  const [proposing, setProposing] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  const names = useNamen();
  const { data: laufende = [] } = useLaufendeThemen();
  const { data: gelesen = {} } = useQuery({
    queryKey: forumSchluessel.lesestand(user?.id),
    queryFn: () => ladeLesestand(user!.id),
    enabled: !!user,
  });

  // „Ungelesen“ als eigene Ansicht über alle Rubriken. Sie steht in der
  // Adresse, damit „Zurück“ aus einem Thema wieder hier landet.
  const [params, setParams] = useSearchParams();
  const nurUngelesen = params.get("ansicht") === "ungelesen";
  const { data: ungelesen = [] } = useQuery({
    queryKey: forumSchluessel.ungelesen(user?.id),
    queryFn: () => ladeUngeleseneThemen(user!.id),
    enabled: !!user,
  });
  const rubrikName = (id: string) => categories.find((c) => c.id === id)?.name ?? "";

  // Mitglieder duerfen vorschlagen; freigeschaltet wird in der Verwaltung.
  const propose = useMutation({
    mutationFn: () =>
      speichereRubrik({
        name: name.trim(),
        description: description.trim() || null,
        status: "vorgeschlagen",
        sort_order: 999,
        created_by: user?.id,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: forumSchluessel.rubriken() });
      setProposing(false); setName(""); setDescription("");
      toast({
        variant: "erfolg",
        title: "Vorschlag eingereicht",
        description: "Die Moderation schaltet die Rubrik frei, dann erscheint sie hier.",
      });
    },
    meta: { fehler: "Vorschlag fehlgeschlagen" },
  });

  const active = categories.filter((c) => c.status === "aktiv");
  const proposed = categories.filter((c) => c.status === "vorgeschlagen");

  return (
    <div className={SEITE}>
      <div className={EINBLENDEN_SEITE}>
        <Seitenkopf
          titel="Forum"
          weitere={proposing || nurUngelesen ? [] : [{ label: "Rubrik vorschlagen", icon: FolderPlus, onSelect: () => setProposing(true) }]}
        />
        {(ungelesen.length > 0 || nurUngelesen) && (
          <div role="group" aria-label="Welche Themen" className="umschalter mb-6">
            <button type="button" aria-pressed={!nurUngelesen} onClick={() => setParams({})}>Alle</button>
            <button type="button" aria-pressed={nurUngelesen} onClick={() => setParams({ ansicht: "ungelesen" })}>Ungelesen <span>{ungelesen.length}</span></button>
          </div>
        )}

        {proposing && (
          <div className="rounded-lg border bg-card p-4 mb-4 space-y-3">
            <div>
              <Label htmlFor="cat-name" className="text-sm">Wie soll die Rubrik heißen?</Label>
              <Input id="cat-name" value={name} autoFocus
                onChange={(e) => setName(e.target.value)} placeholder="z.B. Reisen &amp; Fahrgemeinschaften" />
            </div>
            <div>
              <Label htmlFor="cat-desc" className="text-sm">Wofür ist sie gedacht? (optional)</Label>
              <Input id="cat-desc" value={description}
                onChange={(e) => setDescription(e.target.value)} placeholder="Ein Satz genügt" />
            </div>
            <p className="text-xs text-muted-foreground">
              Dein Vorschlag geht an die Moderation. Sobald er freigegeben ist, erscheint die Rubrik hier.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => { setProposing(false); setName(""); setDescription(""); }}>
                Abbrechen
              </Button>
              <Button onClick={() => propose.mutate()} disabled={!name.trim() || propose.isPending}>
                {propose.isPending ? "Wird gesendet …" : "Vorschlagen"}
              </Button>
            </div>
          </div>
        )}

        {nurUngelesen ? (
          ungelesen.length === 0 ? (
            <div className="py-16 text-center border rounded-lg bg-card">
              <MessageSquare className="mx-auto mb-3 text-muted-foreground" size={30} />
              <p className="text-sm text-muted-foreground">Alles gelesen.</p>
            </div>
          ) : (
            <ul className="chat">{ungelesen.map((t) => <Themenzeile key={t.id} thema={t} name={names[t.created_by]} neu zusatz={rubrikName(t.category_id)} />)}</ul>
          )
        ) : isLoading ? (
          <div className="py-16 text-center text-sm text-muted-foreground">Lade Rubriken …</div>
        ) : (
          <div className="rubriken">
            {active.map((c) => {
              const Icon = iconFor(c.icon);
              const seine = laufende.filter((t) => t.category_id === c.id);
              return (
                <section key={c.id}>
                  <h2><Link to={`/intern/forum/${c.slug}`}><Icon aria-hidden strokeWidth={1.7} /><span>{c.name}</span><ChevronRight aria-hidden strokeWidth={1.7} /></Link></h2>
                  <ul className="chat">
                    {seine.slice(0, 3).map((t) => <Themenzeile key={t.id} thema={t} name={names[t.created_by]} neu={istUngelesen(t, gelesen[t.id])} />)}
                    {seine.length === 0 && <li className="leer">{c.description || "Noch kein Thema."}</li>}
                    {seine.length > 3 && <li className="leer"><Link to={`/intern/forum/${c.slug}`}>Alle {seine.length} Themen</Link></li>}
                  </ul>
                </section>
              );
            })}

            {active.length === 0 && (
              <div className="py-16 text-center border rounded-lg bg-card">
                <MessageSquare className="mx-auto mb-3 text-muted-foreground" size={30} />
                <p className="text-sm text-muted-foreground">Noch keine Rubriken freigegeben.</p>
              </div>
            )}
          </div>
        )}

        {!nurUngelesen && proposed.length > 0 && (
          <div className="mt-8">
            <h2 className="text-sm font-semibold text-muted-foreground mb-2">
              Vorgeschlagen {canManage ? "– warten auf Freigabe" : ""}
            </h2>
            <div className="space-y-2">
              {proposed.map((c) => (
                <div key={c.id} className="flex items-center gap-3 p-3 rounded-lg border border-dashed">
                  <span className="text-sm">{c.name}</span>
                  {c.description && (
                    <span className="text-xs text-muted-foreground truncate">{c.description}</span>
                  )}
                  {canManage && (
                    <Button variant="outline" size="sm" className="ml-auto shrink-0" asChild>
                      <Link to="/intern/verwaltung">Freigeben</Link>
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
