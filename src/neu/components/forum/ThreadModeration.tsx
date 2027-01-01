import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Archive, ArchiveRestore, ChevronLeft, FolderInput, Lock, LockOpen, MoreHorizontal, Pencil, Pin, PinOff, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useToast } from "@/hooks/use-toast";
import { aendereThema, forumSchluessel, ladeRubriken, loescheThema, type ForumThread } from "@/daten/forum";
import { Nachfrage } from "@/neu/components/Nachfrage";

/** Moderation eines Themas: ein Menü neben dem Titel zum Anheften, Schließen, Archivieren, Umbenennen, Verschieben und Löschen. */
export default function ThreadModeration({ thread }: { thread: ForumThread }) {
  const { toast } = useToast();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [offen, setOffen] = useState(false);
  const [verschiebt, setVerschiebt] = useState(false);
  const [fenster, setFenster] = useState<"umbenennen" | "loeschen" | null>(null);
  const [titel, setTitel] = useState(thread.title);

  const { data: rubriken = [] } = useQuery({ queryKey: forumSchluessel.rubriken(), queryFn: ladeRubriken });
  const frisch = () => void qc.invalidateQueries({ queryKey: forumSchluessel.alle });
  const aendern = useMutation({
    mutationFn: (teil: Parameters<typeof aendereThema>[1]) => aendereThema(thread.id, teil),
    onSuccess: () => { setFenster(null); frisch(); },
    meta: { fehler: "Ging nicht" },
  });
  const entfernen = useMutation({
    mutationFn: () => loescheThema(thread.id),
    onSuccess: () => { toast({ variant: "erfolg", title: "Thema gelöscht" }); frisch(); navigate("/intern/forum"); },
    meta: { fehler: "Ging nicht" },
  });

  // Die Absprache zu einer Veranstaltung verschwindet mit ihr. Archivieren geht erst nach dem Termin und nur von Hand,
  // weil Nachbesprechungen noch ein paar Tage brauchen.
  const zuTermin = !!thread.event_id;
  const vorbei = !thread.event_ends_on || new Date(thread.event_ends_on) < new Date(new Date().toDateString());
  // Rubriken, die sich aus Terminen füllen, nehmen keine Themen von Hand an.
  const ziele = rubriken.filter((r) => r.status === "aktiv" && !r.only_auto_threads && r.id !== thread.category_id);

  const zu = () => { setOffen(false); setVerschiebt(false); };
  const setze = (teil: Parameters<typeof aendereThema>[1]) => { zu(); aendern.mutate(teil); };

  return (
    <>
      <Popover open={offen} onOpenChange={(o) => (o ? setOffen(true) : zu())}>
        <PopoverTrigger asChild>
          <button type="button" className="rund" data-name="Thema verwalten" aria-label="Thema verwalten"><MoreHorizontal aria-hidden strokeWidth={1.7} /></button>
        </PopoverTrigger>
        <PopoverContent align="end" className="themamenue">
          {verschiebt ? (
            <>
              <button type="button" className="davor" onClick={() => setVerschiebt(false)}><ChevronLeft aria-hidden />Verschieben nach</button>
              {ziele.map((r) => <button key={r.id} type="button" className="ziel" onClick={() => setze({ category_id: r.id })}>{r.name}</button>)}
            </>
          ) : (
            <>
              <button type="button" onClick={() => setze({ is_pinned: !thread.is_pinned })}>{thread.is_pinned ? <PinOff aria-hidden /> : <Pin aria-hidden />}{thread.is_pinned ? "Nicht mehr anheften" : "Anheften"}</button>
              <button type="button" onClick={() => setze({ is_locked: !thread.is_locked })}>{thread.is_locked ? <LockOpen aria-hidden /> : <Lock aria-hidden />}{thread.is_locked ? "Wieder öffnen" : "Schließen"}</button>
              {(thread.is_archived || !zuTermin || vorbei) && <button type="button" onClick={() => setze({ is_archived: !thread.is_archived })}>{thread.is_archived ? <ArchiveRestore aria-hidden /> : <Archive aria-hidden />}{thread.is_archived ? "Aus dem Archiv holen" : "Archivieren"}</button>}
              <button type="button" onClick={() => { zu(); setTitel(thread.title); setFenster("umbenennen"); }}><Pencil aria-hidden />Umbenennen</button>
              {ziele.length > 0 && <button type="button" onClick={() => setVerschiebt(true)}><FolderInput aria-hidden />Verschieben</button>}
              {zuTermin
                ? <p>Das Thema gehört zu einer Veranstaltung und verschwindet mit ihr.</p>
                : <button type="button" className="rot" onClick={() => { zu(); setFenster("loeschen"); }}><Trash2 aria-hidden />Löschen</button>}
            </>
          )}
        </PopoverContent>
      </Popover>

      {fenster === "loeschen" && (
        <Nachfrage frage="Thema löschen?" hinweis={`„${thread.title}“ verschwindet mit allen Beiträgen.`} ja="Ja, löschen" halten beschaeftigt={entfernen.isPending}
          onJa={() => { setFenster(null); entfernen.mutate(); }} onNein={() => setFenster(null)} />
      )}
      <Dialog open={fenster === "umbenennen"} onOpenChange={(o) => !o && setFenster(null)}>
        <DialogContent className="terminfenster" aria-describedby={undefined}>
          <DialogTitle>Thema umbenennen</DialogTitle>
          <form className="termin-felder" onSubmit={(e) => { e.preventDefault(); if (titel.trim()) aendern.mutate({ title: titel.trim() }); }}>
            <div><label htmlFor="thema-titel">Titel</label><input id="thema-titel" value={titel} onChange={(e) => setTitel(e.target.value)} /></div>
            <button type="submit" className="knopf" disabled={!titel.trim() || aendern.isPending}>Speichern</button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
