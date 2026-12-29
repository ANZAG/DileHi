import ForumEditor from "@/components/forum/ForumEditorNachgeladen";
import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { EINBLENDEN_SEITE } from "@/lib/einblenden";
import { Plus, MessageSquare, Archive, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/useAuth";
import { forumSchluessel, legeThemaAn, ladeRubriken, ladeLesestand, ladeThemen, istUngelesen } from "@/daten/forum";
import { useMitgliederverzeichnis } from "@/daten/mitglieder";
import { SEITE } from "@/lib/layout";
import { Seitenkopf } from "@/components/intern/Seitenkopf";
import { NichtDa } from "@/components/NichtDa";
import { Themenzeile } from "@/components/forum/Themenzeile";

export default function ForumCategory() {
  const { slug } = useParams<{ slug: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [composing, setComposing] = useState(false);
  const [zeigeArchiv, setZeigeArchiv] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");

  const { data: categories = [] } = useQuery({ queryKey: forumSchluessel.rubriken(), queryFn: ladeRubriken });
  const category = categories.find((c) => c.slug === slug);

  const { data: threads = [], isLoading } = useQuery({
    queryKey: forumSchluessel.themenIn(category?.id),
    queryFn: () => ladeThemen(category!.id),
    enabled: !!category?.id,
  });

  const { data: gelesen = {} } = useQuery({
    queryKey: forumSchluessel.lesestand(user?.id),
    queryFn: () => ladeLesestand(user!.id),
    enabled: !!user,
  });

  const { data: verzeichnis } = useMitgliederverzeichnis();
  const names = useMemo(() => {
    const map: Record<string, string> = {};
    (verzeichnis ?? []).forEach((m) => { map[m.id] = m.display_name; });
    return map;
  }, [verzeichnis]);

  const create = useMutation({
    mutationFn: () =>
      legeThemaAn({ categoryId: category!.id, title, body, userId: user!.id }),
    onSuccess: (thread) => {
      queryClient.invalidateQueries({ queryKey: forumSchluessel.themenIn(category?.id) });
      queryClient.invalidateQueries({ queryKey: forumSchluessel.rubrikStaende() });
      setComposing(false); setTitle(""); setBody("");
      navigate(`/intern/forum/thema/${thread.id}`);
    },
    meta: { fehler: "Thema konnte nicht angelegt werden" },
  });

  const bodyIsEmpty = body.replace(/<[^>]*>/g, "").trim() === "";

  // Archiviertes steht zugeklappt unter den laufenden Themen.
  const laufend = threads.filter((t) => !t.is_archived);
  const archiviert = threads.filter((t) => t.is_archived);

  if (!category) {
    return <NichtDa text="Diese Rubrik gibt es nicht, oder sie ist für dich nicht sichtbar." zurueck="/intern/forum" ziel="Zum Forum" />;
  }

  return (
    <div className={SEITE}>
      <div className={EINBLENDEN_SEITE}>
        <Seitenkopf
          krumen={[{ label: "Forum", to: "/intern/forum" }]}
          titel={category.name}
          untertitel={category.description}
          aktion={/* In der Terminrubrik entsteht jedes Thema aus einer Veranstaltung;
              die Regel selbst steht in der Datenbank. */
            !composing && !category.only_auto_threads && (
              <Button size="sm" onClick={() => setComposing(true)}>
                <Plus size={15} className="mr-1" /> Neues Thema
              </Button>
            )}
        />

        {composing && (
          <div className="rounded-lg border bg-card p-4 mb-6 space-y-3">
            <div>
              <Label htmlFor="thread-title" className="text-sm">Worum geht es?</Label>
              <Input
                id="thread-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Kurzer, sprechender Titel"
                autoFocus
              />
            </div>
            <ForumEditor
              value={body}
              onChange={setBody}
              placeholder="Beschreibe dein Anliegen … (@ erwähnt jemanden)"
              members={Object.entries(names).map(([id, display_name]) => ({ id, display_name }))}
            />
            <div className="flex flex-wrap gap-2 justify-end">
              <Button variant="ghost" onClick={() => { setComposing(false); setTitle(""); setBody(""); }}>
                Abbrechen
              </Button>
              <Button
                onClick={() => create.mutate()}
                disabled={!title.trim() || bodyIsEmpty || create.isPending}
              >
                {create.isPending ? "Wird angelegt …" : "Thema eröffnen"}
              </Button>
            </div>
          </div>
        )}

        {isLoading ? (
          <p className="py-16 text-center text-sm text-muted-foreground">Lade Themen …</p>
        ) : laufend.length === 0 ? (
          // Nicht `threads`: Auch wenn alles im Archiv liegt, gehört hier ein Satz dazu hin.
          <div className="py-16 text-center border rounded-lg bg-card">
            <MessageSquare className="mx-auto mb-3 text-muted-foreground" size={30} />
            <p className="text-sm text-muted-foreground">
              {archiviert.length > 0
                ? archiviert.length === 1
                  ? "Nichts Laufendes – das eine Thema dieser Rubrik liegt im Archiv darunter."
                  : `Nichts Laufendes – alle ${archiviert.length} Themen dieser Rubrik liegen im Archiv darunter.`
                : category.only_auto_threads
                  ? "Hier erscheint zu jeder Veranstaltung eine Absprache, sobald ein Termin angelegt wird."
                  : "Noch kein Thema. Fang gern an, so bleibt es nicht leer."}
            </p>
          </div>
        ) : (
          <ul className="divide-y rounded-lg border bg-card overflow-hidden">
            {laufend.map((t) => (
              <Themenzeile key={t.id} thema={t} herkunft={names[t.created_by] ?? "Mitglied"} neu={istUngelesen(t, gelesen[t.id])} />
            ))}
          </ul>
        )}

        {archiviert.length > 0 && (
          <div className="mt-6">
            <button
              type="button"
              aria-expanded={zeigeArchiv}
              onClick={() => setZeigeArchiv(!zeigeArchiv)}
              className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
            >
              <Archive size={14} />
              Archiv ({archiviert.length})
              <ChevronDown size={14} className={`transition-transform ${zeigeArchiv ? "rotate-180" : ""}`} />
            </button>

            {zeigeArchiv && (
              <ul className="divide-y rounded-lg border bg-card overflow-hidden mt-2 opacity-80">
                {archiviert.map((t) => <Themenzeile key={t.id} thema={t} herkunft={names[t.created_by] ?? "Mitglied"} />)}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
