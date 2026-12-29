import { Link } from "react-router-dom";
import { Archive, Lock, Pin } from "lucide-react";
import type { ForumThread } from "@/daten/forum";
import { vorWieLange } from "@/lib/datumsmuster";

/** Ein Thema in einer Liste des Forums: Titel, letzter Beitrag und Zahl der Beiträge. */
export function Themenzeile({ thema, herkunft, neu = false }: {
  thema: ForumThread;
  /** Steht vor dem letzten Beitrag: wer das Thema eröffnet hat oder die Rubrik. */
  herkunft: string;
  /** Hebt Themen hervor, in denen es Ungelesenes gibt. */
  neu?: boolean;
}) {
  return (
    <li>
      <Link
        to={`/intern/forum/thema/${thema.id}`}
        className={`flex items-center gap-3 p-4 hover:bg-muted/40 transition-colors group ${neu ? "bg-primary/5" : ""}`}
      >
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 flex-wrap">
            {neu && <span className="h-2 w-2 rounded-full bg-primary shrink-0" aria-hidden />}
            {thema.is_pinned && <Pin size={13} className="text-primary shrink-0" aria-label="Angeheftet" />}
            {thema.is_locked && <Lock size={13} className="text-muted-foreground shrink-0" aria-label="Geschlossen" />}
            {thema.is_archived && <Archive size={13} className="text-muted-foreground shrink-0" aria-label="Archiviert" />}
            <span className={`min-w-0 break-words ${neu ? "font-semibold" : "font-medium"} group-hover:text-primary transition-colors`}>
              {thema.title}
            </span>
            {neu && <span className="text-xs font-medium bg-primary text-primary-foreground rounded-full px-2 py-0.5">neu</span>}
          </span>
          <span className="block text-xs text-muted-foreground mt-0.5">
            {herkunft} · letzter Beitrag {vorWieLange(thema.last_post_at)}
          </span>
        </span>
        <span className="text-xs text-muted-foreground shrink-0 tabular-nums">
          {thema.post_count} {thema.post_count === 1 ? "Beitrag" : "Beiträge"}
        </span>
      </Link>
    </li>
  );
}
