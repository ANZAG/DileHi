import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ladeNamen, wahlSchluessel } from "@/daten/wahlen";
import {
  ladeKontaktantworten, ladeKontaktnachrichten, loescheKontaktnachricht, websiteSchluessel,
} from "@/daten/website";
import { invokeFunction } from "@/lib/functionError";
import { useAuth } from "@/hooks/useAuth";
import { useWoerter } from "@/hooks/useBranding";
import { Trash2, ChevronDown, Reply, MessageSquare } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useToast } from "@/hooks/use-toast";
import { sanitizePostHtml } from "@/components/forum/sanitize";
import { useWegklappen, Wegklappen } from "@/components/ui/wegklappen";

const ContactMessages = () => {
  const { hasPermission } = useAuth();
  const woerter = useWoerter();
  const canReply = hasPermission("contacts.reply");
  const canDelete = hasPermission("contacts.delete");
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [loeschenId, setLoeschenId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const { data: contactMessages = [] } = useQuery({
    queryKey: websiteSchluessel.nachrichten(),
    queryFn: ladeKontaktnachrichten,
  });

  const { data: allReplies = [] } = useQuery({
    queryKey: websiteSchluessel.antworten(),
    queryFn: ladeKontaktantworten,
  });

  const { data: profiles = [] } = useQuery({
    queryKey: wahlSchluessel.namen(),
    queryFn: ladeNamen,
  });

  const { wegklappen, istWeg } = useWegklappen();
  const deleteContactMessage = useMutation({
    mutationFn: loescheKontaktnachricht,
    onSuccess: (_, id) => wegklappen(id, () => Promise.all([
      queryClient.invalidateQueries({ queryKey: websiteSchluessel.nachrichten() }),
      queryClient.invalidateQueries({ queryKey: websiteSchluessel.antworten() }),
    ])),
  });

  const handleReply = async (email: string, name: string, contactMessageId: string) => {
    if (!replyText.trim()) return;
    setSending(true);
    try {
      const data = await invokeFunction<{ success?: boolean }>("reply-contact", {
        body: { to: email, name, message: replyText.trim(), contact_message_id: contactMessageId },
      });
      if (!data?.success) throw new Error("Die Antwort ist nicht rausgegangen.");
      toast({ variant: "erfolg", title: "Antwort gesendet" });
      setReplyTo(null);
      setReplyText("");
      queryClient.invalidateQueries({ queryKey: websiteSchluessel.antworten() });
    } catch (err) {
      toast({ title: "Fehler beim Senden", description: (err as Error).message, variant: "destructive" });
    } finally {
      setSending(false);
    }
  };

  const parseMessage = (message: string) => {
    const lines = message.split("\n");
    const fields: { label: string; value: string }[] = [];
    let freeText = "";
    for (const line of lines) {
      const match = line.match(/^(Name|Organisation|Art|Datum|Ort|Besucherzahl|Epoche|Nachricht):\s*(.+)/);
      if (match) {
        fields.push({ label: match[1], value: match[2] });
      } else if (line.trim()) {
        freeText += (freeText ? "\n" : "") + line;
      }
    }
    return { fields, freeText, isStructured: fields.length >= 2 };
  };

  const getProfileName = (userId: string) => {
    const p = profiles.find((pr) => pr.id === userId);
    return p?.display_name || "Unbekannt";
  };

  if (contactMessages.length === 0) {
    return <p className="text-sm text-muted-foreground py-4 text-center">Keine Nachrichten vorhanden.</p>;
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground max-w-prose">
        Was über das Kontaktformular der Website hereinkommt. Antworten kannst du
        direkt hier – die Mail geht dann im Namen {woerter.organisationGenitiv} raus, nicht von
        deiner eigenen Adresse.
      </p>

      {contactMessages.map((msg) => {
        const parsed = parseMessage(msg.message);
        const isStructured = parsed.isStructured;
        const summaryFields = isStructured
          ? parsed.fields.filter((f) => f.label === "Name" || f.label === "Organisation")
          : [];
        const detailFields = isStructured
          ? parsed.fields.filter((f) => f.label !== "Name" && f.label !== "Organisation")
          : [];
        const replies = allReplies.filter((r) => r.contact_message_id === msg.id);

        return (
          <Wegklappen key={msg.id} weg={istWeg(msg.id)}>
            <div className="p-3 rounded-lg border bg-background">
              <div className="flex justify-between items-start">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium">{msg.name} ({msg.email})</p>
                  <p className="text-xs text-muted-foreground">
                    {new Date(msg.created_at).toLocaleDateString("de-DE")}{" "}
                    {new Date(msg.created_at).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}
                  </p>

                  {isStructured ? (
                    <div className="mt-2">
                      {summaryFields.map((f, i) => (
                        <p key={i} className="text-sm">
                          <span className="font-medium">{f.label}:</span> {f.value}
                        </p>
                      ))}
                      {detailFields.length > 0 && (
                        <Collapsible>
                          <CollapsibleTrigger className="flex items-center gap-1 text-xs text-primary hover:underline mt-1">
                            Details anzeigen <ChevronDown size={12} />
                          </CollapsibleTrigger>
                          <CollapsibleContent className="mt-2 space-y-1">
                            {detailFields.map((f, i) => (
                              <p key={i} className="text-sm">
                                <span className="font-medium">{f.label}:</span> {f.value}
                              </p>
                            ))}
                          </CollapsibleContent>
                        </Collapsible>
                      )}
                    </div>
                  ) : (
                    // Nachrichten kommen als HTML; ältere sind reiner Text und
                    // werden mit ihren Zeilenumbrüchen unverändert angezeigt.
                    <div
                      className="text-sm mt-2 prose prose-sm dark:prose-invert max-w-none
                        prose-p:my-1 whitespace-pre-wrap"
                      dangerouslySetInnerHTML={{ __html: sanitizePostHtml(msg.message) }}
                    />
                  )}

                  {replies.length > 0 && (
                    <Collapsible>
                      <CollapsibleTrigger className="flex items-center gap-1 text-xs text-primary hover:underline mt-2">
                        <MessageSquare size={12} />
                        {replies.length} {replies.length === 1 ? "Antwort" : "Antworten"} anzeigen
                        <ChevronDown size={12} />
                      </CollapsibleTrigger>
                      <CollapsibleContent className="mt-2 space-y-2">
                        {replies.map((reply) => (
                          <div key={reply.id} className="pl-3 border-l-2 border-primary/30">
                            <p className="text-xs text-muted-foreground">
                              {getProfileName(reply.replied_by)} · {new Date(reply.created_at).toLocaleDateString("de-DE")}{" "}
                              {new Date(reply.created_at).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}
                            </p>
                            <p className="text-sm whitespace-pre-wrap">{reply.message}</p>
                          </div>
                        ))}
                      </CollapsibleContent>
                    </Collapsible>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {canReply && (
                    <button
                      onClick={() => {
                        setReplyTo(replyTo === msg.id ? null : msg.id);
                        setReplyText("");
                        setLoeschenId(null);
                      }}
                      className="text-muted-foreground hover:text-primary p-1.5"
                      title="Antworten"
                      aria-label={`Antwort an ${msg.name} schreiben`}
                      aria-expanded={replyTo === msg.id}
                    >
                      <Reply size={14} />
                    </button>
                  )}
                  {/* Ein Klick auf den Papierkorb löschte die Anfrage sofort. */}
                  {canDelete && (
                    <button
                      onClick={() => { setLoeschenId(msg.id); setReplyTo(null); }}
                      className="text-muted-foreground hover:text-destructive p-1.5"
                      title="Löschen"
                      aria-label={`Nachricht von ${msg.name} löschen`}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>

              {loeschenId === msg.id && (
                <div className="mt-3 border-t pt-3 space-y-2">
                  <p className="text-sm text-destructive font-medium">
                    Nachricht von {msg.name} wirklich löschen? Die Antworten dazu gehen mit.
                  </p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => { deleteContactMessage.mutate(msg.id); setLoeschenId(null); }}
                      className="px-3 py-1.5 rounded-md bg-destructive text-destructive-foreground text-xs font-medium hover:bg-destructive/90"
                    >
                      Ja, löschen
                    </button>
                    <button onClick={() => setLoeschenId(null)} className="px-3 py-1.5 rounded-md border text-xs font-medium hover:bg-muted">
                      Abbrechen
                    </button>
                  </div>
                </div>
              )}

              {replyTo === msg.id && (
                <div className="mt-3 space-y-2 border-t pt-3">
                  <textarea
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    rows={3}
                    placeholder={`Antwort an ${msg.name} …`}
                    aria-label={`Antwort an ${msg.name}`}
                    className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleReply(msg.email, msg.name, msg.id)}
                      disabled={sending || !replyText.trim()}
                      className="px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 disabled:opacity-50"
                    >
                      {sending ? "Wird gesendet …" : "Senden"}
                    </button>
                    <button
                      onClick={() => { setReplyTo(null); setReplyText(""); }}
                      className="px-3 py-1.5 rounded-md border text-xs font-medium hover:bg-muted"
                    >
                      Abbrechen
                    </button>
                  </div>
                </div>
              )}
            </div>
          </Wegklappen>
        );
      })}
    </div>
  );
};

export default ContactMessages;
