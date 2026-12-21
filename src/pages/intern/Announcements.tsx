import { useState, useRef } from "react";
import MarkdownToolbar from "@/components/markdown/MarkdownToolbar";
import MarkdownContent from "@/components/markdown/MarkdownContent";
import { EINBLENDEN_SEITE } from "@/lib/einblenden";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  ankuendigungSchluessel, ladeAnkuendigungen, ladeAntworten, ladeVerfasser, legeAnkuendigungAn, legeAntwortAn,
  loescheAnkuendigung, trageAnhangEin,
} from "@/daten/ankuendigungen";
import { useAuth } from "@/hooks/useAuth";
import { Plus, Paperclip, ChevronDown, ChevronRight, Send, Upload } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { SEITE } from "@/lib/layout";
import { fehlermeldung } from "@/lib/fehlermeldung";
import { Seitenkopf } from "@/components/intern/Seitenkopf";
import { Button } from "@/components/ui/button";
import { useWegklappen, Wegklappen } from "@/components/ui/wegklappen";

const Announcements = () => {
  const { user, hasPermission } = useAuth();
  const isVorstand = hasPermission("announcements.moderate");
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ title: "", content: "" });
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [replyTexts, setReplyTexts] = useState<Record<string, string>>({});
  const [uploadingFile, setUploadingFile] = useState<string | null>(null);
  const [loeschenId, setLoeschenId] = useState<string | null>(null);
  const newContentRef = useRef<HTMLTextAreaElement>(null);

  const { data: announcements = [], isLoading } = useQuery({
    queryKey: ankuendigungSchluessel.liste(),
    queryFn: ladeAnkuendigungen,
  });

  const { data: replies = [] } = useQuery({
    queryKey: ankuendigungSchluessel.antworten(),
    queryFn: ladeAntworten,
  });

  // Nur die Profile der Verfasser laden, nicht alle Mitglieder.
  const authorIds = [
    ...new Set([
      ...announcements.map((a) => a.created_by),
      ...replies.map((r) => r.created_by),
    ]),
  ];

  const { data: profiles = [] } = useQuery({
    queryKey: ankuendigungSchluessel.verfasser(authorIds),
    queryFn: () => ladeVerfasser(authorIds),
    enabled: authorIds.length > 0,
  });

  const profileMap = new Map(profiles.map((p) => [p.id, p.display_name]));
  const getName = (userId: string) => profileMap.get(userId) || "Unbekannt";

  // Die neueste Ankündigung ist aufgeklappt, bis jemand sie ausdrücklich zuklappt;
  // das merkt sich der Schlüssel "__collapsed_<id>", damit sie zugeklappt bleibt.
  const newestId = announcements[0]?.id;

  const isExpanded = (id: string) => {
    if (expandedIds.has(id)) return true;
    if (id === newestId && !expandedIds.has("__collapsed_" + id)) return true;
    return false;
  };

  const toggleExpanded = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (isExpanded(id)) {
        next.delete(id);
        if (id === newestId) next.add("__collapsed_" + id);
      } else {
        next.add(id);
        next.delete("__collapsed_" + id);
      }
      return next;
    });
  };

  const addAnnouncement = useMutation({
    mutationFn: () => legeAnkuendigungAn({ title: form.title, content: form.content, created_by: user!.id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ankuendigungSchluessel.liste() });
      setShowForm(false);
      setForm({ title: "", content: "" });
      toast({ variant: "erfolg", title: "Ankündigung erstellt" });
    },
    onError: () => toast({ title: "Fehler", variant: "destructive" }),
  });

  const { wegklappen, istWeg } = useWegklappen();
  const deleteAnnouncement = useMutation({
    mutationFn: loescheAnkuendigung,
    onSuccess: (_, id) => {
      toast({ variant: "erfolg", title: "Gelöscht" });
      return wegklappen(id, () => queryClient.invalidateQueries({ queryKey: ankuendigungSchluessel.liste() }));
    },
  });

  const addReply = useMutation({
    mutationFn: async (announcementId: string) => {
      const text = replyTexts[announcementId]?.trim();
      if (!text) return;
      await legeAntwortAn({ announcement_id: announcementId, content: text, created_by: user!.id });
    },
    onSuccess: (_, announcementId) => {
      queryClient.invalidateQueries({ queryKey: ankuendigungSchluessel.antworten() });
      setReplyTexts((prev) => ({ ...prev, [announcementId]: "" }));
    },
    onError: () => toast({ title: "Fehler", variant: "destructive" }),
  });

  const uploadFile = async (announcementId: string, file: File) => {
    setUploadingFile(announcementId);
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const path = `announcements/${announcementId}/${Date.now()}_${safeName}`;
      const { error: uploadError } = await supabase.storage
        .from("internal-files")
        .upload(path, file);
      if (uploadError) throw uploadError;

      await trageAnhangEin({ announcement_id: announcementId, name: file.name, storage_path: path });

      queryClient.invalidateQueries({ queryKey: ankuendigungSchluessel.liste() });
      toast({ variant: "erfolg", title: "Datei hochgeladen" });
    } catch (err) {
      toast({ title: "Upload-Fehler", description: fehlermeldung(err), variant: "destructive" });
    }
    setUploadingFile(null);
  };

  const openFile = async (storagePath: string) => {
    const { data, error } = await supabase.storage.from("internal-files").createSignedUrl(storagePath, 300);
    if (error || !data?.signedUrl) {
      toast({ title: "Fehler beim Öffnen", variant: "destructive" });
      return;
    }
    window.open(data.signedUrl, "_blank");
  };

  const getReplies = (announcementId: string) =>
    replies.filter((r) => r.announcement_id === announcementId);

  return (
    <div className={SEITE}>
      <div className={EINBLENDEN_SEITE}>
        <Seitenkopf
          titel="Versammlungen"
          aktion={isVorstand && (
            <Button size="sm" onClick={() => setShowForm(!showForm)} aria-expanded={showForm}>
              <Plus size={16} /> Neue Ankündigung
            </Button>
          )}
        />

        {showForm && (
          <div className="p-4 rounded-lg border bg-card mb-6 space-y-3">
            <input
              placeholder="Titel *"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
            />
            <div className="border rounded-md p-2 bg-background">
              <MarkdownToolbar textareaRef={newContentRef} value={form.content} onChange={(v) => setForm({ ...form, content: v })} />
              <textarea
                ref={newContentRef}
                placeholder="Inhalt *"
                value={form.content}
                onChange={(e) => setForm({ ...form, content: e.target.value })}
                className="w-full rounded-md border-0 bg-background px-1 py-1 text-sm min-h-[120px] focus:outline-none resize-none"
              />
            </div>
            <button
              onClick={() => form.title && form.content && addAnnouncement.mutate()}
              disabled={!form.title || !form.content || addAnnouncement.isPending}
              className="px-4 py-2 text-sm rounded-md bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
            >
              Veröffentlichen
            </button>
          </div>
        )}

        {isLoading ? (
          <div className="text-center text-muted-foreground py-12">Laden …</div>
        ) : announcements.length === 0 ? (
          <div className="text-center text-muted-foreground py-12">Noch keine Ankündigungen.</div>
        ) : (
          <div className="space-y-3">
            {announcements.map((a) => {
              const expanded = isExpanded(a.id);
              const announcementReplies = getReplies(a.id);

              return (
                <Wegklappen key={a.id} weg={istWeg(a.id)}>
                  <div className="rounded-lg border bg-card overflow-hidden">
                    {/* Die Überschrift steht außen um den Knopf: Ein `h2` im
                        Knopf ist kein zulässiger Inhalt. Das Löschen lag als
                        `span` mit `onClick` im selben Knopf und war mit der
                        Tastatur nicht zu erreichen; es steht jetzt am Fuß. */}
                    <h2 className="font-sans font-normal">
                      <button
                        onClick={() => toggleExpanded(a.id)}
                        aria-expanded={expanded}
                        aria-controls={`ankuendigung-${a.id}`}
                        className="w-full flex items-start gap-1 p-4 hover:bg-muted/50 transition-colors text-left"
                      >
                        {expanded
                          ? <ChevronDown size={16} className="shrink-0 mt-1.5" />
                          : <ChevronRight size={16} className="shrink-0 mt-1.5" />}
                        <span className="min-w-0 flex-1">
                          <span className="font-serif text-base sm:text-lg font-semibold">{a.title}</span>{" "}
                          <span className="text-xs text-muted-foreground ml-2">
                            {new Date(a.created_at).toLocaleDateString("de-DE", { day: "2-digit", month: "long", year: "numeric" })}
                          </span>{" "}
                          {announcementReplies.length > 0 && (
                            <span className="text-xs px-1.5 py-0.5 rounded bg-muted text-muted-foreground ml-2">
                              {announcementReplies.length} {announcementReplies.length === 1 ? "Antwort" : "Antworten"}
                            </span>
                          )}
                        </span>
                      </button>
                    </h2>

                    {expanded && (
                      <div id={`ankuendigung-${a.id}`} className="px-5 pb-5 space-y-4">
                        <MarkdownContent content={a.content} />

                        {a.announcement_files && a.announcement_files.length > 0 && (
                          <div className="flex flex-wrap gap-2">
                            {a.announcement_files.map((f: { id: string; name: string; storage_path: string }) => (
                              <button
                                key={f.id}
                                onClick={() => openFile(f.storage_path)}
                                className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                              >
                                <Paperclip size={12} /> {f.name}
                              </button>
                            ))}
                          </div>
                        )}

                        <label className="inline-flex items-center gap-1.5 rounded-sm text-xs text-muted-foreground hover:text-foreground cursor-pointer focus-within:outline-none focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2">
                          <Upload size={14} />
                          {uploadingFile === a.id ? "Wird hochgeladen…" : "Datei anhängen"}
                          <input
                            type="file"
                            className="sr-only"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) uploadFile(a.id, file);
                              e.target.value = "";
                            }}
                          />
                        </label>

                        {announcementReplies.length > 0 && (
                          <div className="space-y-2 border-t pt-3">
                            {announcementReplies.map((reply) => (
                              <div key={reply.id} className="pl-3 border-l-2 border-primary/20">
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-medium">{getName(reply.created_by)}</span>
                                  <span className="text-xs text-muted-foreground">
                                    {new Date(reply.created_at).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                                  </span>
                                </div>
                                <p className="text-sm text-muted-foreground mt-0.5">{reply.content}</p>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="flex gap-2 pt-1">
                          <input
                            placeholder="Antwort schreiben…"
                            aria-label={`Auf „${a.title}“ antworten`}
                            value={replyTexts[a.id] || ""}
                            onChange={(e) => setReplyTexts((prev) => ({ ...prev, [a.id]: e.target.value }))}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" && replyTexts[a.id]?.trim()) addReply.mutate(a.id);
                            }}
                            className="flex-1 h-9 rounded-md border border-input bg-background px-3 text-sm"
                          />
                          <button
                            onClick={() => replyTexts[a.id]?.trim() && addReply.mutate(a.id)}
                            disabled={!replyTexts[a.id]?.trim() || addReply.isPending}
                            aria-label="Antwort absenden"
                            className="p-2 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                          >
                            <Send size={14} />
                          </button>
                        </div>

                        {isVorstand && (
                          <div className="pt-3 border-t">
                            {loeschenId === a.id ? (
                              <div className="p-3 rounded-md bg-destructive/10 border border-destructive/20 space-y-2">
                                <p className="text-sm font-medium text-destructive">
                                  Ankündigung „{a.title}“ wirklich löschen? Antworten und Anhänge gehen mit.
                                </p>
                                <div className="flex gap-2">
                                  <button
                                    onClick={() => { setLoeschenId(null); deleteAnnouncement.mutate(a.id); }}
                                    className="px-3 py-1.5 text-sm rounded-md bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                  >
                                    Ja, löschen
                                  </button>
                                  <button onClick={() => setLoeschenId(null)} className="px-3 py-1.5 text-sm rounded-md border hover:bg-muted">
                                    Abbrechen
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex justify-end">
                                <button
                                  onClick={() => setLoeschenId(a.id)}
                                  className="px-3 py-1.5 text-xs rounded-md border text-destructive hover:bg-destructive/10"
                                >
                                  Ankündigung löschen
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </Wegklappen>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default Announcements;
