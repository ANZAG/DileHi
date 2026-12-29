import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { dokumentSchluessel, ladeDokumente, legeDokumentAn, loescheDokument } from "@/daten/dokumente";
import { useWoerter } from "@/hooks/useBranding";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { EINBLENDEN_SEITE } from "@/lib/einblenden";
import { Upload, Trash2, FileText, FolderOpen } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { SEITE } from "@/lib/layout";
import { useDokumentkategorien, sichtbare } from "@/hooks/useDokumentkategorien";
import { Feld } from "@/components/ui/feld";
import { Seitenkopf } from "@/components/intern/Seitenkopf";
import { useWegklappen, Wegklappen } from "@/components/ui/wegklappen";
import { datumDe } from "@/lib/datum";
import { Sicherheitsfrage } from "@/components/ui/sicherheitsfrage";
import { endungVon } from "@/lib/dateiname";
import { legeDateiMitEintragAb, entferneDateien } from "@/daten/ablage";
import { fehlermeldung } from "@/lib/fehlermeldung";
import { useDateiOeffnen } from "@/hooks/useDateiOeffnen";
import { Auswahl } from "@/components/ui/auswahl";

/** Die Dokumente des Vereins; die Ablagen und wer sie sehen darf stehen in der Datenbank. */
const Documents = () => {
  const woerter = useWoerter();
  const { user, hasPermission } = useAuth();
  const canManageDocs = hasPermission("documents.manage");
  const { data: alleKategorien = [] } = useDokumentkategorien();
  const CATEGORIES = sichtbare(alleKategorien, hasPermission);
  const { toast } = useToast();
  const oeffneDatei = useDateiOeffnen();
  const qc = useQueryClient();
  const [uploading, setUploading] = useState(false);
  const [hochladenOffen, setHochladenOffen] = useState(false);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("");
  const [file, setFile] = useState<File | null>(null);

  // Was jemand sehen darf, entscheidet allein die Richtlinie auf der Tabelle.
  const { data: docs = [], isLoading } = useQuery({
    queryKey: dokumentSchluessel.liste(),
    queryFn: ladeDokumente,
  });

  // In welche Ablage das Hochgeladene kommt, solange niemand gewählt hat.
  const gewaehlt =
    category ||
    CATEGORIES.find((c) => c.key === "sonstiges")?.key ||
    CATEGORIES[0]?.key ||
    "";

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !title.trim()) return;

    setUploading(true);
    const path = `${crypto.randomUUID()}.${endungVon(file.name) || "bin"}`;
    try {
      await legeDateiMitEintragAb("documents", path, file, () =>
        legeDokumentAn({
          title: title.trim(),
          category: gewaehlt,
          storage_path: path,
          file_name: file.name,
          uploaded_by: user!.id,
        }));
      toast({ variant: "erfolg", title: "Dokument hochgeladen" });
      setTitle("");
      setCategory("");
      setFile(null);
      setHochladenOffen(false);
      qc.invalidateQueries({ queryKey: dokumentSchluessel.alle });
    } catch (err) {
      toast({ title: "Nicht hochgeladen", description: fehlermeldung(err), variant: "destructive" });
    } finally {
      setUploading(false);
    }
  };

  const { wegklappen, istWeg } = useWegklappen();
  const deleteMutation = useMutation({
    mutationFn: async (doc: { id: string; storage_path: string }) => {
      // Erst der Eintrag: Lehnt die Datenbank ab, ist die Datei noch da.
      await loescheDokument(doc.id);
      await entferneDateien("documents", [doc.storage_path]);
    },
    onSuccess: (_, doc) => {
      toast({ variant: "erfolg", title: "Dokument gelöscht" });
      return wegklappen(doc.id, () => qc.invalidateQueries({ queryKey: dokumentSchluessel.alle }));
    },
  });

  const grouped = CATEGORIES.map((cat) => ({
    ...cat,
    docs: docs.filter((d) => d.category === cat.key),
  })).filter((g) => g.docs.length > 0);

  // Lesen ist der Zweck der Seite, Hochladen die Ausnahme – darum im Dialog.
  const hochladen = canManageDocs && (
    <Dialog open={hochladenOffen} onOpenChange={setHochladenOffen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <Upload size={16} className="mr-1" /> Dokument hochladen
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Dokument hochladen</DialogTitle>
          <DialogDescription>
            PDF, Word-, OpenDocument- oder Textdatei. Die Ablage entscheidet, wer es sehen darf.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleUpload} className="space-y-4">
          <div className="grid grid-cols-1 gap-4">
            <div className="space-y-1">
              <Label htmlFor="doc-title">Titel</Label>
              <Input id="doc-title" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} />
            </div>
            <div className="space-y-1">
              <Feld label="Kategorie">
                <Auswahl
                  wert={gewaehlt}
                  onWechsel={setCategory}
                  optionen={CATEGORIES.map((c) => ({ wert: c.key, label: c.label }))}
                  className="h-10"
                />
              </Feld>
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="doc-file">Datei</Label>
            <Input
              id="doc-file"
              type="file"
              accept=".pdf,.doc,.docx,.odt,.txt"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              required
            />
          </div>
          <Button type="submit" disabled={uploading || !file || !title.trim()} size="sm">
            <Upload size={16} className="mr-1" />
            {uploading ? "Wird hochgeladen…" : "Hochladen"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );

  return (
    <div className={SEITE}>
      <div className={EINBLENDEN_SEITE}>
        <Seitenkopf titel={woerter.dokumente} aktion={hochladen} />

        {isLoading ? (
          <p className="text-sm text-muted-foreground">Lade Dokumente…</p>
        ) : grouped.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground">
            <FolderOpen size={40} className="mx-auto mb-3 opacity-50" />
            <p>Noch keine Dokumente vorhanden.</p>
          </div>
        ) : (
          // Offen, weil die Liste der Zweck der Seite ist – zugeklappt findet
          // auch die Seitensuche nichts.
          <Accordion type="multiple" defaultValue={grouped.map((g) => g.key)} className="space-y-4">
            {grouped.map((group) => (
              <AccordionItem key={group.key} value={group.key} className="border rounded-lg">
                <AccordionTrigger ebene={2} className="px-4 py-3 font-serif text-lg font-semibold hover:no-underline">
                  {group.label} ({group.docs.length})
                </AccordionTrigger>
                <AccordionContent className="px-4 pb-4">
                  <div className="space-y-2">
                    {group.docs.map((doc) => (
                      <Wegklappen key={doc.id} weg={istWeg(doc.id)}>
                        <div className="flex items-center justify-between p-3 rounded-lg border bg-card">
                          {/* Der Titel oeffnet das Dokument, nicht nur ein
                              Symbol am Zeilenende. */}
                          <button
                            onClick={() => oeffneDatei("documents", doc.storage_path)}
                            aria-label={`„${doc.title}“ öffnen`}
                            className="flex items-center gap-3 min-w-0 flex-1 text-left rounded-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 group/doc"
                          >
                            <FileText size={18} className="text-primary shrink-0" />
                            <span className="min-w-0">
                              <span className="block text-sm font-medium truncate group-hover/doc:underline">{doc.title}</span>
                              <span className="block text-xs text-muted-foreground truncate">{doc.file_name} · {datumDe(doc.created_at)}</span>
                            </span>
                          </button>
                          <div className="flex items-center gap-1 shrink-0 pl-2">
                            {canManageDocs && (
                              <Sicherheitsfrage
                                ausloeser={
                                  <Button variant="ghost" size="icon" aria-label={`„${doc.title}“ löschen`}>
                                    <Trash2 size={16} className="text-destructive" />
                                  </Button>
                                }
                                titel="Dokument löschen?"
                                bestaetigen="Löschen"
                                onBestaetigen={() => deleteMutation.mutate(doc)}
                              >
                                „{doc.title}“ wird unwiderruflich gelöscht.
                              </Sicherheitsfrage>
                            )}
                          </div>
                        </div>
                      </Wegklappen>
                    ))}
                  </div>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        )}
      </div>
    </div>
  );
};

export default Documents;
