import { lazy, Suspense, useState } from "react";
import { useNavigate } from "react-router-dom";
import { EINBLENDEN_SEITE } from "@/lib/einblenden";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useDateiablage } from "@/daten/einstellungen";
import {
  benenneQuelleUm, gueltigeLesefassung, ladeLesefassungen, ladeNachfotografieren, ladeOrdner, ladeQuelleFuerVorschau, ladeQuellen, ladeSeitenAuftraege, legeOrdnerAn, legeQuelleAn, linkVon, ordnerMitWeg, passtZurSuche,
  loescheOrdner, loescheQuelle, quellenSchluessel, verschiebeQuelle, verwerfeNachfotografieren, verwerfeSeitenAuftrag, type Lesefassung, type NeuFotografieren, type OrdnerMitWeg, type SeitenAuftrag,
} from "@/daten/quellen";
import { nachfotografierenText, seitenLesen, seitenText, TAUSCH_MAX } from "@/lib/scan/seitentausch";
import { bilderMitgeben } from "@/lib/scan/uebernahme";
import { useAuth } from "@/hooks/useAuth";
import { Plus, Search, ExternalLink, Trash2, Folder, FolderPlus, Upload, FileText, Globe, ArrowUp, Loader2, CheckCircle2, Pencil, Eye, FolderInput, AlertTriangle, ScanLine, Camera, Smartphone } from "lucide-react";
import {
  attachFile, deleteSourceWithFile, downloadUrl, previewUrl as sharePointPreview, quelleSpeichern, registerSource, uploadToSharePoint,
} from "@/lib/sharePointFiles";
import type { PdfDatei } from "@/components/PdfAnzeige";
import { amHandy } from "@/lib/handy";
import { useToast } from "@/hooks/use-toast";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Feld } from "@/components/ui/feld";
import { Seitenkopf } from "@/components/intern/Seitenkopf";
import { useKategorien } from "@/hooks/useKategorien";
import { SEITE } from "@/lib/layout";
import { TextTrefferListe } from "@/components/scan/TextTrefferListe";
import { fehlermeldung } from "@/lib/fehlermeldung";
import { useWegklappen, Wegklappen } from "@/components/ui/wegklappen";
import { Wischen } from "@/components/ui/wischen";
import { speichereAls } from "@/lib/herunterladen";
import { sichererName, endungVon } from "@/lib/dateiname";
import { legeDateiMitEintragAb, ladeKurzadresse, ladeDatei } from "@/daten/ablage";

const IMAGE_EXTENSIONS = ["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp"];

const isPreviewable = (path: string) => {
  const ext = endungVon(path);
  return ["pdf", ...IMAGE_EXTENSIONS].includes(ext);
};

/** Eine Quelle, wie die Seite sie braucht. Die Datei liegt in Supabase (file_path) oder in SharePoint (drive_item_id). */
interface SourceRow {
  id: string;
  title: string;
  content: string | null;
  url: string | null;
  file_path: string | null;
  drive_item_id?: string | null;
  file_name?: string | null;
  file_missing?: boolean;
  file_size?: number | null;
  folder_id: string | null;
  created_by: string;
}

/** Der Name, an dem sich ablesen lässt, was für eine Datei es ist. */
const fileLabel = (s: SourceRow) => s.file_name ?? s.file_path ?? "";

/**
 * Was die Vorschau von SharePoint zeigen kann – mehr als der Browser allein,
 * auch Word, Excel und PowerPoint.
 */
const SHAREPOINT_PREVIEW = [
  "pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "odt", "ods", "odp", "rtf", "txt", ...IMAGE_EXTENSIONS,
];
const kannVorschau = (s: SourceRow) =>
  s.drive_item_id
    ? SHAREPOINT_PREVIEW.includes(endungVon(fileLabel(s)))
    : isPreviewable(fileLabel(s));

const megabyte = (bytes: number) => `${Math.max(1, Math.round(bytes / 1e6))} MB`;

const PdfAnzeige = lazy(() => import("@/components/PdfAnzeige"));

interface UploadProgress {
  fileName: string;
  progress: number;
  status: "uploading" | "done" | "error";
  error?: string;
}

const Sources = () => {
  const { user, hasPermission } = useAuth();
  const darfFremdeOrdnerLoeschen = hasPermission("epoch_sources.manage");
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const kategorien = useKategorien();
  const [epochFilter, setEpochFilter] = useState("");
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [showFolderForm, setShowFolderForm] = useState(false);
  const [folderName, setFolderName] = useState("");
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [form, setForm] = useState({ epoch: "", title: "", content: "", url: "" });
  const [folderDeleteConfirm, setFolderDeleteConfirm] = useState<string | null>(null);
  const [uploads, setUploads] = useState<UploadProgress[]>([]);
  const [uploadTitles, setUploadTitles] = useState<Record<string, string>>({});
  const [showUploadDialog, setShowUploadDialog] = useState(false);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [editingSource, setEditingSource] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewTitle, setPreviewTitle] = useState("");
  const [previewIsImage, setPreviewIsImage] = useState(false);
  /** PDF, das die Seite selbst anzeigt, ab welcher Seite. */
  const [vorschauPdf, setVorschauPdf] = useState<{ datei: PdfDatei; seite?: number } | null>(null);
  /** Die Quelle in der Vorschau, wenn sich ihre Seiten neu fotografieren lassen. */
  const [tauschQuelle, setTauschQuelle] = useState<string | null>(null);
  const [tauschEingabe, setTauschEingabe] = useState("");
  const navigate = useNavigate();
  const canManageStorage = hasPermission("system.integrations");

  const activeEpoch = epochFilter || kategorien[0]?.value || "";

  const { data: seitenAuftraege = [] } = useQuery({
    queryKey: quellenSchluessel.seitenAuftraege(),
    queryFn: ladeSeitenAuftraege,
    // Der Server arbeitet die Aufträge alle Viertelstunde ab.
    refetchInterval: (q) => ((q.state.data ?? []).some((a) => !a.fehler) ? 60_000 : false),
  });
  const auftraegeVon = (id: string) => seitenAuftraege.filter((a) => a.sourceId === id);
  const auftragVerwerfen = useMutation({
    mutationFn: verwerfeSeitenAuftrag,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: quellenSchluessel.seitenAuftraege() }),
  });

  const { data: lesefassungen = new Map<string, Lesefassung>() } = useQuery({
    queryKey: quellenSchluessel.lesefassungen(),
    queryFn: ladeLesefassungen,
  });
  const { data: neuFotografieren = [] } = useQuery({
    queryKey: quellenSchluessel.nachfotografieren(),
    queryFn: ladeNachfotografieren,
  });
  const vorschlagVerwerfen = useMutation({
    mutationFn: verwerfeNachfotografieren,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: quellenSchluessel.nachfotografieren() }),
  });
  /**
   * Was der Server an einer Quelle zum Nachfotografieren vorschlägt – ohne
   * Seiten, die gerade ersetzt werden. Fotografieren und Ausblenden darf, wer
   * die Datei auch sonst ersetzen darf.
   */
  const nachfotografieren = (s: SourceRow) => {
    const inArbeit = new Set(auftraegeVon(s.id).filter((a) => !a.fehler).flatMap((a) => a.seiten));
    const liste = neuFotografieren.filter((x) => x.sourceId === s.id && !inArbeit.has(x.seite));
    if (!s.drive_item_id || (s.created_by !== user?.id && !canManageStorage)) return { neuFotografieren: liste };
    return {
      neuFotografieren: liste,
      onNeuFotografieren: () => navigate(`/intern/quellen/scannen?ersetzen=${s.id}&seiten=${liste.slice(0, TAUSCH_MAX).map((x) => x.seite).join(",")}`),
      onVorschlagVerwerfen: () => vorschlagVerwerfen.mutate(s.id),
    };
  };

  // Wohin neue Dateien gehen. Eingestellt unter Verwaltung → Dateiablage.
  const { data: fileStorage = "supabase" } = useDateiablage({ staleTime: 5 * 60 * 1000 });

  const { data: folders = [] } = useQuery({
    queryKey: quellenSchluessel.ordnerIn(activeEpoch),
    queryFn: () => ladeOrdner(activeEpoch),
  });

  const { data: sources = [], isLoading } = useQuery({
    queryKey: quellenSchluessel.quellenIn(activeEpoch),
    queryFn: () => ladeQuellen(activeEpoch),
  });

  const currentFolders = folders.filter((f) =>
    currentFolderId ? f.parent_id === currentFolderId : !f.parent_id
  );

  const currentSources = sources.filter((s) =>
    currentFolderId ? s.folder_id === currentFolderId : !s.folder_id
  );

  const ordnerWege = ordnerMitWeg(folders);
  const parentFolder = currentFolderId
    ? folders.find((f) => f.id === currentFolderId)
    : null;

  const addSource = useMutation({
    mutationFn: () =>
      legeQuelleAn({
        epoch: activeEpoch,
        title: form.title,
        content: form.content || null,
        url: form.url || null,
        folder_id: currentFolderId,
        created_by: user!.id,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: quellenSchluessel.quellen() });
      setShowForm(false);
      setForm({ epoch: activeEpoch, title: "", content: "", url: "" });
      toast({ variant: "erfolg", title: "Quelle hinzugefügt" });
    },
  });

  const createFolder = useMutation({
    mutationFn: () =>
      legeOrdnerAn({
        epoch: activeEpoch,
        name: folderName,
        parent_id: currentFolderId,
        created_by: user!.id,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: quellenSchluessel.ordner() });
      setShowFolderForm(false);
      setFolderName("");
      toast({ variant: "erfolg", title: "Ordner erstellt" });
    },
  });

  const { wegklappen, istWeg } = useWegklappen();
  const deleteSource = useMutation({
    mutationFn: async (id: string) => {
      const s = sources.find((x) => x.id === id);
      // Mit Datei über die Edge Function, damit die Datei mitgelöscht wird;
      // eine Datei in SharePoint geht in den Papierkorb der Website.
      if (s?.drive_item_id || s?.file_path) {
        await deleteSourceWithFile(id);
        return;
      }
      await loescheQuelle(id);
    },
    onSuccess: (_, id) => {
      toast({ variant: "erfolg", title: "Quelle gelöscht" });
      return wegklappen(id, () => queryClient.invalidateQueries({ queryKey: quellenSchluessel.quellen() }));
    },
    meta: { fehler: "Nicht gelöscht" },
  });

  // Einen Ordner mit allem darin löschen, Dateien eingeschlossen. Die Kaskade
  // der Datenbank kennt die Dateien in `internal-files` oder SharePoint nicht;
  // deshalb erst die Quellen einzeln wie in `deleteSource`, dann den Ordner.
  // Scheitert eine Quelle (löschen darf nur, wer sie angelegt hat), bricht das
  // Ganze ab – sonst blieben Dateien ohne Oberfläche zurück.
  const deleteFolder = useMutation({
    mutationFn: async (id: string) => {
      // Der Ordner und alles, was unter ihm hängt.
      const betroffen = new Set<string>([id]);
      for (;;) {
        const vorher = betroffen.size;
        for (const f of folders) {
          if (f.parent_id && betroffen.has(f.parent_id)) betroffen.add(f.id);
        }
        if (betroffen.size === vorher) break;
      }

      for (const q of sources.filter((x) => x.folder_id && betroffen.has(x.folder_id))) {
        if (q.drive_item_id || q.file_path) {
          await deleteSourceWithFile(q.id);
        } else {
          await loescheQuelle(q.id);
        }
      }

      await loescheOrdner(id);
    },
    onSuccess: (_, id) => {
      toast({ variant: "erfolg", title: "Ordner und Inhalt gelöscht" });
      return wegklappen(id, () => Promise.all([
        queryClient.invalidateQueries({ queryKey: quellenSchluessel.ordner() }),
        queryClient.invalidateQueries({ queryKey: quellenSchluessel.quellen() }),
      ])).finally(() => setFolderDeleteConfirm(null));
    },
    meta: { fehler: "Nicht gelöscht" },
  });

  const updateSourceTitle = useMutation({
    mutationFn: ({ id, title }: { id: string; title: string }) => benenneQuelleUm(id, title),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: quellenSchluessel.quellen() });
      setEditingSource(null);
      toast({ variant: "erfolg", title: "Titel aktualisiert" });
    },
  });

  const moveSource = useMutation({
    mutationFn: ({ id, folder_id }: { id: string; folder_id: string | null }) => verschiebeQuelle(id, folder_id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: quellenSchluessel.quellen() });
      toast({ variant: "erfolg", title: "Quelle verschoben" });
    },
    meta: { fehler: "Fehler beim Verschieben" },
  });

  const handleFilesSelected = (files: FileList | File[]) => {
    const fileArray = Array.from(files);
    if (fileArray.length === 0) return;
    const titles: Record<string, string> = {};
    fileArray.forEach((f) => {
      // Dateiname ohne Endung als vorgeschlagener Titel.
      const nameWithoutExt = f.name.replace(/\.[^/.]+$/, "");
      titles[f.name] = nameWithoutExt;
    });
    setUploadTitles(titles);
    setPendingFiles(fileArray);
    setShowUploadDialog(true);
  };

  const scannenAdresse = `/intern/quellen/scannen?epoche=${encodeURIComponent(activeEpoch)}${currentFolderId ? `&ordner=${currentFolderId}` : ""}`;
  const seitenEinesBuchs = fileStorage === "sharepoint" && pendingFiles.length > 1 && pendingFiles.every((f) => f.type.startsWith("image/"));

  const alsBuchUebernehmen = () => {
    bilderMitgeben(pendingFiles);
    setPendingFiles([]);
    setShowUploadDialog(false);
    navigate(scannenAdresse);
  };

  const uploadSourceFiles = async () => {
    setShowUploadDialog(false);
    const fileArray = pendingFiles;
    if (fileArray.length === 0) return;

    const newUploads: UploadProgress[] = fileArray.map((f) => ({
      fileName: f.name,
      progress: 0,
      status: "uploading" as const,
    }));
    setUploads((prev) => [...prev, ...newUploads]);

    let gelungen = 0;
    for (let i = 0; i < fileArray.length; i++) {
      const file = fileArray[i];
      const safeName = sichererName(file.name);
      const path = `sources/${activeEpoch}/${Date.now()}_${safeName}`;
      const progress = (anteil: number) =>
        setUploads((prev) =>
          prev.map((u) =>
            u.fileName === file.name && u.status === "uploading"
              ? { ...u, progress: Math.round(anteil * 100) }
              : u
          )
        );

      try {
        const customTitle = uploadTitles[file.name] || file.name;

        if (fileStorage === "sharepoint") {
          // Direkt zu Microsoft, in Stücken – mit echtem Fortschritt.
          const item = await uploadToSharePoint(file, activeEpoch, progress);
          await registerSource({ driveItemId: item.id, title: customTitle, epoch: activeEpoch, folderId: currentFolderId });
        } else {
          progress(0.5);
          await legeDateiMitEintragAb("internal-files", path, file, () =>
            legeQuelleAn({
              epoch: activeEpoch,
              title: customTitle,
              content: `Datei: ${file.name}`,
              file_path: path,
              folder_id: currentFolderId,
              created_by: user!.id,
            }));
        }
        gelungen++;

        setUploads((prev) =>
          prev.map((u) =>
            u.fileName === file.name && u.status === "uploading"
              ? { ...u, progress: 100, status: "done" }
              : u
          )
        );
      } catch (err) {
        setUploads((prev) =>
          prev.map((u) =>
            u.fileName === file.name && u.status === "uploading"
              ? { ...u, status: "error", error: fehlermeldung(err) }
              : u
          )
        );
      }
    }

    queryClient.invalidateQueries({ queryKey: quellenSchluessel.quellen() });
    setPendingFiles([]);
    setUploadTitles({});
    toast({
      title: `${gelungen} von ${fileArray.length} Datei${fileArray.length !== 1 ? "en" : ""} hochgeladen`,
      variant: gelungen < fileArray.length ? "destructive" : undefined,
    });

    setTimeout(() => {
      setUploads((prev) => prev.filter((u) => u.status === "uploading"));
    }, 3000);
  };

  const previewSourceFile = async (s: SourceRow, seite?: number) => {
    // Ersetzen ändert die Datei: wie Umbenennen nur für den, der sie angelegt hat.
    const darfErsetzen = s.created_by === user?.id || canManageStorage;
    setTauschQuelle(s.drive_item_id && darfErsetzen && endungVon(fileLabel(s)) === "pdf" ? s.id : null);
    setTauschEingabe(seite ? String(seite) : "");
    if (s.drive_item_id) {
      try {
        // Bilder direkt: Sie sind klein, und ein Bild zeigt der Browser auch
        // dann an, wenn SharePoint es eigentlich zum Speichern schickt.
        if (IMAGE_EXTENSIONS.includes(endungVon(fileLabel(s)))) {
          const d = await downloadUrl(s.id, { ansehen: true });
          setPreviewTitle(s.title);
          setPreviewIsImage(true);
          setPreviewUrl(d.url);
          return;
        }
        // Alles andere blättert seitenweise, auch grosse Scans, die der Browser
        // nicht ganz laden könnte.
        const { url, pdf } = await sharePointPreview(s.id, amHandy());
        setPreviewTitle(s.title);
        setPreviewIsImage(false);
        if (pdf) setVorschauPdf({ datei: pdf, seite });
        else setPreviewUrl(url ?? null);
      } catch (err) {
        toast({
          title: "Keine Vorschau möglich",
          description: `${(err as Error).message} Herunterladen geht trotzdem.`,
          variant: "destructive",
        });
      }
      return;
    }
    try {
      const adresse = await ladeKurzadresse("internal-files", s.file_path!);
      setPreviewTitle(s.title);
      setPreviewIsImage(IMAGE_EXTENSIONS.includes(endungVon(s.file_path!)));
      setPreviewUrl(adresse);
    } catch (err) {
      toast({ title: "Keine Vorschau möglich", description: fehlermeldung(err), variant: "destructive" });
    }
  };

  const downloadSourceFile = async (s: SourceRow, lesefassung = false) => {
    const title = s.title;
    if (s.drive_item_id) {
      try {
        const meldung = (anteil: number) => ({ title: "Wird heruntergeladen", description: `${title}: ${Math.round(anteil * 100)} %` });
        let hinweis: ReturnType<typeof toast> | null = null;
        await quelleSpeichern(s.id, lesefassung, (anteil) => {
          if (hinweis) hinweis.update({ ...meldung(anteil), id: hinweis.id });
          else hinweis = toast(meldung(anteil));
        });
        (hinweis as ReturnType<typeof toast> | null)?.dismiss();
      } catch (err) {
        toast({ title: "Download-Fehler", description: (err as Error).message, variant: "destructive" });
      }
      return;
    }
    try {
      speichereAls(await ladeDatei("internal-files", s.file_path!), title);
    } catch (err) {
      toast({ title: "Nicht heruntergeladen", description: fehlermeldung(err), variant: "destructive" });
    }
  };

  // Eine Datei an eine Quelle hängen, deren Datei fehlt; Titel, Ordner und
  // Urheber des Eintrags bleiben.
  const attachToSource = async (s: SourceRow, file: File) => {
    setUploads((prev) => [...prev, { fileName: file.name, progress: 0, status: "uploading" }]);
    const setze = (patch: Partial<UploadProgress>) =>
      setUploads((prev) => prev.map((u) => (u.fileName === file.name && u.status === "uploading" ? { ...u, ...patch } : u)));
    try {
      const item = await uploadToSharePoint(file, activeEpoch, (anteil) => setze({ progress: Math.round(anteil * 100) }));
      await attachFile(s.id, item.id);
      setze({ progress: 100, status: "done" });
      queryClient.invalidateQueries({ queryKey: quellenSchluessel.quellen() });
      toast({ variant: "erfolg", title: "Datei nachgereicht" });
    } catch (err) {
      setze({ status: "error", error: (err as Error).message });
    }
  };

  /**
   * Eine Fundstelle aus der Textsuche ansehen. Die Vorschau von SharePoint
   * springt anders als `PdfAnzeige` nicht auf eine Seite; deshalb steht die Seite im Titel.
   */
  const fundstelleOeffnen = async (sourceId: string, seite?: number) => {
    const data = await ladeQuelleFuerVorschau(sourceId).catch(() => null);
    if (!data) {
      toast({ title: "Quelle nicht gefunden", variant: "destructive" });
      return;
    }
    await previewSourceFile({ ...data, title: seite ? `${data.title} – PDF-Seite ${seite}` : data.title }, seite);
  };

  const searchResults = search
    ? sources.filter((s) => passtZurSuche(s, search))
    : null;

  return (
    <div className={SEITE}>
      <div className={EINBLENDEN_SEITE}>
        <Seitenkopf
          titel="Quellensammlung"
          aktion={
            <Button size="sm" onClick={() => setShowForm(true)}>
              <Plus size={16} /> Quelle hinzufügen
            </Button>
          }
          weitere={[
            { label: "Ordner anlegen", icon: FolderPlus, onSelect: () => setShowFolderForm(true) },
            ...(fileStorage === "sharepoint"
              ? [{
                  label: "Buch scannen",
                  icon: ScanLine,
                  to: scannenAdresse,
                }]
              : []),
          ]}
        />

        <Dialog open={showFolderForm} onOpenChange={setShowFolderForm}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Ordner anlegen</DialogTitle>
              <DialogDescription>
                {parentFolder ? `Der Ordner entsteht in „${parentFolder.name}“.` : "Der Ordner entsteht auf der obersten Ebene dieser Kategorie."}
              </DialogDescription>
            </DialogHeader>
            <form
              onSubmit={(e) => { e.preventDefault(); if (folderName) createFolder.mutate(); }}
              className="space-y-4"
            >
              <div className="space-y-1">
                <Feld label="Name">
                  <Input value={folderName} onChange={(e) => setFolderName(e.target.value)} required autoFocus />
                </Feld>
              </div>
              <Button type="submit" disabled={!folderName || createFolder.isPending} className="w-full">
                Ordner anlegen
              </Button>
            </form>
          </DialogContent>
        </Dialog>

        {/* Ein Eintrag mit Text und Link ist ebenso eine Quelle wie eine
            hochgeladene Datei – deshalb eine Handlung für beides. */}
        <Dialog open={showForm} onOpenChange={setShowForm}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Quelle hinzufügen</DialogTitle>
              <DialogDescription>
                Lade Dateien hoch oder beschreibe eine Quelle mit Text und Link.
              </DialogDescription>
            </DialogHeader>
            <label className="flex items-center justify-center gap-2 rounded-md border border-dashed px-3 py-4 text-sm hover:bg-muted cursor-pointer focus-within:outline-none focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2">
              <Upload size={16} aria-hidden /> Dateien auswählen …
              <input
                type="file"
                className="sr-only"
                multiple
                onChange={(e) => {
                  if (e.target.files?.length) { setShowForm(false); handleFilesSelected(e.target.files); }
                  e.target.value = "";
                }}
              />
            </label>
            <p className="text-center text-xs text-muted-foreground">oder ohne Datei</p>
            <form
              onSubmit={(e) => { e.preventDefault(); if (form.title) addSource.mutate(); }}
              className="space-y-3"
            >
              <div className="space-y-1">
                <Feld label="Titel">
                  <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
                </Feld>
              </div>
              <div className="space-y-1">
                <Feld label="Beschreibung oder Inhalt">
                  <Textarea value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} className="min-h-[80px]" />
                </Feld>
              </div>
              <div className="space-y-1">
                <Feld label="Link (freiwillig)">
                  <Input type="url" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://…" />
                </Feld>
              </div>
              <Button type="submit" disabled={!form.title || addSource.isPending} className="w-full">
                Quelle speichern
              </Button>
            </form>
          </DialogContent>
        </Dialog>

        <div className="flex flex-col sm:flex-row gap-2 mb-6">
          <div className="relative flex-1 min-w-0">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              placeholder="Suchen…"
              aria-label="Quellen durchsuchen"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full h-10 rounded-md border border-input bg-background pl-9 pr-3 text-sm"
            />
          </div>
          <div className="grid grid-cols-3 sm:flex gap-1">
            {kategorien.map((e) => (
              <button
                key={e.value}
                onClick={() => { setEpochFilter(e.value); setCurrentFolderId(null); }}
                aria-pressed={activeEpoch === e.value}
                className={`px-3 py-2 text-xs rounded-md border text-center ${activeEpoch === e.value ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}
              >
                {e.label}
              </button>
            ))}
          </div>
        </div>

        {uploads.length > 0 && (
          <div className="mb-4 space-y-2 p-3 rounded-lg border bg-card">
            <p className="text-xs font-medium text-muted-foreground mb-1">Upload-Fortschritt</p>
            {uploads.map((u, i) => (
              <div key={`${u.fileName}-${i}`} className="space-y-1">
                <div className="flex items-center gap-2 text-xs">
                  {u.status === "uploading" && <Loader2 size={12} className="animate-spin text-primary shrink-0" />}
                  {u.status === "done" && <CheckCircle2 size={12} className="text-green-600 shrink-0" />}
                  {u.status === "error" && <span className="text-destructive shrink-0">✕</span>}
                  <span className="truncate flex-1 min-w-0">{u.fileName}</span>
                  <span className="text-muted-foreground shrink-0">{u.progress}%</span>
                </div>
                <Progress value={u.progress} className="h-1" />
                {u.error && <p className="text-xs text-destructive">{u.error}</p>}
              </div>
            ))}
          </div>
        )}

        {searchResults ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">{searchResults.length} Ergebnis{searchResults.length !== 1 ? "se" : ""}</p>
            {searchResults.map((s: SourceRow) => (
              <Wegklappen key={s.id} weg={istWeg(s.id)}><SourceItem source={s} user={user} lesefassung={gueltigeLesefassung(s, lesefassungen)} auftraege={auftraegeVon(s.id)} {...nachfotografieren(s)} onAuftragVerwerfen={(id) => auftragVerwerfen.mutate(id)} onDelete={(id) => deleteSource.mutate(id)} onDownload={downloadSourceFile} onPreview={previewSourceFile} onAttach={fileStorage === "sharepoint" && (s.created_by === user?.id || canManageStorage) ? attachToSource : undefined} onEdit={(id, title) => { setEditingSource(id); setEditTitle(title); }} editingId={editingSource} editTitle={editTitle} onEditTitleChange={setEditTitle} onEditSave={(id) => updateSourceTitle.mutate({ id, title: editTitle })} onEditCancel={() => setEditingSource(null)} folders={ordnerWege} onMove={(id, folderId) => moveSource.mutate({ id, folder_id: folderId })} /></Wegklappen>
            ))}
            <TextTrefferListe
              suche={search}
              epochName={(wert) => kategorien.find((k) => k.value === wert)?.label ?? wert}
              onOeffnen={(id, seite) => void fundstelleOeffnen(id, seite)}
            />
          </div>
        ) : (
          <>
            {currentFolderId && (
              <div className="mb-4 space-y-1">
                <button onClick={() => setCurrentFolderId(parentFolder?.parent_id || null)} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
                  <ArrowUp size={14} /> Übergeordneter Ordner
                </button>
                <h2 className="font-semibold">{ordnerWege.find((o) => o.id === currentFolderId)?.weg}</h2>
              </div>
            )}

            {isLoading ? (
              <div className="text-center text-muted-foreground py-12">Laden...</div>
            ) : (
              <div className="space-y-2">
                {currentFolders.map((f) => (
                  <Wegklappen key={f.id} weg={istWeg(f.id)}>
                    <div className="p-3 rounded-lg border bg-card hover:bg-muted/50 transition-colors">
                      {folderDeleteConfirm === f.id ? (
                        <div className="space-y-2">
                          <p className="text-sm text-destructive font-medium">
                            Ordner „{f.name}“ und alle Inhalte wirklich löschen?
                          </p>
                          <div className="flex gap-2">
                            <button
                              onClick={() => deleteFolder.mutate(f.id)}
                              disabled={deleteFolder.isPending}
                              className="px-3 py-1.5 text-sm rounded-md bg-destructive text-destructive-foreground hover:bg-destructive/90 disabled:opacity-50"
                            >
                              Ja, löschen
                            </button>
                            <button onClick={() => setFolderDeleteConfirm(null)} className="px-3 py-1.5 text-sm rounded-md border hover:bg-muted">
                              Abbrechen
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between">
                          <button
                            onClick={() => setCurrentFolderId(f.id)}
                            aria-label={`Ordner „${f.name}“ öffnen`}
                            className="flex items-center gap-2 text-sm font-medium min-w-0 flex-1 text-left py-1"
                          >
                            <Folder size={18} className="text-primary shrink-0" /> <span className="truncate">{f.name}</span>
                          </button>
                          {(f.created_by === user?.id || darfFremdeOrdnerLoeschen) && (
                            <button
                              onClick={() => {
                                // Mitglieder dürfen eigene Ordner nur ohne fremde Dateien darin löschen.
                                if (!darfFremdeOrdnerLoeschen && f.created_by === user?.id) {
                                  const folderSources = sources.filter(s => s.folder_id === f.id);
                                  const hasForeignFiles = folderSources.some(s => s.created_by !== user?.id);
                                  if (hasForeignFiles) {
                                    toast({ title: "Ordner enthält Dateien anderer Mitglieder", description: "Du kannst nur leere oder eigene Ordner löschen.", variant: "destructive" });
                                    return;
                                  }
                                }
                                setFolderDeleteConfirm(f.id);
                              }}
                              aria-label={`Ordner „${f.name}“ löschen`}
                              className="text-muted-foreground hover:text-destructive p-1.5 shrink-0"
                            >
                              <Trash2 size={16} />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </Wegklappen>
                ))}

                {currentSources.length === 0 && currentFolders.length === 0 ? (
                  <div className="text-center text-muted-foreground py-8">
                    {currentFolderId ? "Keine Quellen in diesem Ordner." : "Noch keine Quellen angelegt."}
                  </div>
                ) : (
                  currentSources.map((s: SourceRow) => (
                    <Wegklappen key={s.id} weg={istWeg(s.id)}><SourceItem source={s} user={user} lesefassung={gueltigeLesefassung(s, lesefassungen)} auftraege={auftraegeVon(s.id)} {...nachfotografieren(s)} onAuftragVerwerfen={(id) => auftragVerwerfen.mutate(id)} onDelete={(id) => deleteSource.mutate(id)} onDownload={downloadSourceFile} onPreview={previewSourceFile} onAttach={fileStorage === "sharepoint" && (s.created_by === user?.id || canManageStorage) ? attachToSource : undefined} onEdit={(id, title) => { setEditingSource(id); setEditTitle(title); }} editingId={editingSource} editTitle={editTitle} onEditTitleChange={setEditTitle} onEditSave={(id) => updateSourceTitle.mutate({ id, title: editTitle })} onEditCancel={() => setEditingSource(null)} folders={ordnerWege} onMove={(id, folderId) => moveSource.mutate({ id, folder_id: folderId })} /></Wegklappen>
                  ))
                )}
              </div>
            )}
          </>
        )}

        <Dialog open={showUploadDialog} onOpenChange={setShowUploadDialog}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Dateien hochladen</DialogTitle>
            </DialogHeader>
            <div className="space-y-3 max-h-[60vh] overflow-y-auto">
              {seitenEinesBuchs && (
                <div className="rounded-md border border-primary/40 bg-primary/5 p-3 space-y-2 text-sm">
                  <p>Sind das Seiten aus einem Buch? Dann wird daraus eine einzige Quelle mit durchsuchbarem Text.</p>
                  <Button size="sm" onClick={alsBuchUebernehmen}>
                    <ScanLine size={16} /> Zu einem Buch zusammenfügen
                  </Button>
                  <p className="text-xs text-muted-foreground">Sonst wird jedes Bild eine eigene Quelle:</p>
                </div>
              )}
              {pendingFiles.map((f) => (
                <div key={f.name} className="space-y-1">
                  <label className="text-xs text-muted-foreground truncate block">{f.name}</label>
                  <input
                    value={uploadTitles[f.name] || ""}
                    onChange={(e) => setUploadTitles((prev) => ({ ...prev, [f.name]: e.target.value }))}
                    placeholder="Titel eingeben"
                    className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                  />
                </div>
              ))}
            </div>
            <button
              onClick={uploadSourceFiles}
              className="w-full mt-2 px-4 py-2 text-sm rounded-md bg-primary text-primary-foreground hover:bg-primary/90"
            >
              {pendingFiles.length} Datei{pendingFiles.length !== 1 ? "en" : ""} hochladen
            </button>
          </DialogContent>
        </Dialog>

        <Dialog
          open={!!previewUrl || !!vorschauPdf}
          onOpenChange={() => {
            setVorschauPdf(null);
            // Vorschauen aus SharePoint liegen als geladene Datei im Speicher.
            if (previewUrl?.startsWith("blob:")) URL.revokeObjectURL(previewUrl);
            setPreviewUrl(null);
          }}
        >
          <DialogContent className="max-w-4xl max-h-[90vh]">
            <DialogHeader>
              <DialogTitle className="truncate">{previewTitle}</DialogTitle>
            </DialogHeader>
            {previewUrl && (
              previewIsImage ? (
                <img src={previewUrl} alt={previewTitle} className="max-w-full max-h-[70vh] object-contain mx-auto" />
              ) : (
                <iframe src={previewUrl} className="w-full h-[70vh] border rounded" title={previewTitle} allow="fullscreen" />
              )
            )}
            {vorschauPdf && (
              <Suspense fallback={<div className="h-[56dvh] animate-pulse rounded border bg-muted/40" />}>
                <PdfAnzeige datei={vorschauPdf.datei} seite={vorschauPdf.seite} titel={previewTitle} />
              </Suspense>
            )}
            {(previewUrl || vorschauPdf) && tauschQuelle && (
              <form
                className="flex flex-wrap items-center gap-2 text-sm"
                onSubmit={(e) => {
                  e.preventDefault();
                  const seiten = seitenLesen(tauschEingabe);
                  if (seiten) navigate(`/intern/quellen/scannen?ersetzen=${tauschQuelle}&seiten=${seiten.join(",")}`);
                }}
              >
                <label htmlFor="tausch-seiten" className="text-muted-foreground">Seite schlecht? PDF-Seite</label>
                <input
                  id="tausch-seiten"
                  value={tauschEingabe}
                  onChange={(e) => setTauschEingabe(e.target.value)}
                  placeholder="z. B. 26"
                  inputMode="decimal"
                  className="w-28 h-9 rounded-md border border-input bg-background px-2"
                />
                <Button type="submit" size="sm" disabled={!seitenLesen(tauschEingabe)}>
                  <Camera size={16} /> Neu fotografieren
                </Button>
              </form>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
};

interface SourceItemProps {
  source: SourceRow;
  user: { id: string } | null;
  onDelete: (id: string) => void;
  onDownload: (s: SourceRow, lesefassung?: boolean) => void;
  onPreview: (s: SourceRow) => void;
  /** Kleinere Fassung neben dem Original, wenn es eine gibt. */
  lesefassung: Lesefassung | null;
  /** Bestellte Austausche von Seiten dieser Quelle. */
  auftraege: SeitenAuftrag[];
  onAuftragVerwerfen: (id: string) => void;
  /** Seiten, die der Server nach dem Lesen zum Nachfotografieren vorschlägt. */
  neuFotografieren: NeuFotografieren[];
  /** Gesetzt, wenn man diese Seiten neu fotografieren darf. */
  onNeuFotografieren?: () => void;
  onVorschlagVerwerfen?: () => void;
  /** Gesetzt, wenn hier eine fehlende Datei nachgereicht werden darf. */
  onAttach?: (s: SourceRow, file: File) => void;
  onEdit: (id: string, title: string) => void;
  editingId: string | null;
  editTitle: string;
  onEditTitleChange: (val: string) => void;
  onEditSave: (id: string) => void;
  onEditCancel: () => void;
  /** Alle Ordner der Kategorie als Ziele zum Verschieben. */
  folders: OrdnerMitWeg[];
  onMove: (id: string, folderId: string | null) => void;
}

/**
 * Hinweiszeile an einer Quelle, die sich auf dem Handy wegwischen lässt, wenn
 * man sie ausblenden darf. Der Knopf „Ausblenden“ in der Zeile bleibt.
 */
const WischenWennErlaubt = ({ onWischen, children }: { onWischen?: () => void; children: React.ReactNode }) =>
  onWischen ? (
    <Wischen aktion="Ausblenden" onWischen={onWischen} className="basis-full">{children}</Wischen>
  ) : (
    <>{children}</>
  );

const SourceItem = ({ source: s, user, lesefassung, auftraege, onAuftragVerwerfen, neuFotografieren, onNeuFotografieren, onVorschlagVerwerfen, onDelete, onDownload, onPreview, onAttach, onEdit, editingId, editTitle, onEditTitleChange, onEditSave, onEditCancel, folders, onMove }: SourceItemProps) => {
  const [showMove, setShowMove] = useState(false);
  const [loeschenOffen, setLoeschenOffen] = useState(false);
  const hasFile = !!(s.drive_item_id || s.file_path) && !s.file_missing;
  const link = linkVon(s);

  // Ein Klick auf den Papierkorb löschte die Quelle samt Datei sofort. Die
  // Rückfrage steht wie beim Ordner in der Zeile selbst.
  if (loeschenOffen) {
    return (
      <div className="p-4 rounded-lg border bg-card space-y-2">
        <p className="text-sm text-destructive font-medium">
          Quelle „{s.title}“ wirklich löschen?
          {hasFile && " Die hinterlegte Datei wird mitgelöscht."}
        </p>
        <div className="flex gap-2">
          <button
            onClick={() => { setLoeschenOffen(false); onDelete(s.id); }}
            className="px-3 py-1.5 text-sm rounded-md bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            Ja, löschen
          </button>
          <button onClick={() => setLoeschenOffen(false)} className="px-3 py-1.5 text-sm rounded-md border hover:bg-muted">
            Abbrechen
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 rounded-lg border bg-card flex items-start justify-between gap-3 overflow-hidden">
      <div className="min-w-0 flex-1">
        {editingId === s.id ? (
          <div className="flex items-center gap-2">
            <input
              value={editTitle}
              onChange={(e) => onEditTitleChange(e.target.value)}
              className="flex-1 h-8 rounded-md border border-input bg-background px-2 text-sm min-w-0"
              onKeyDown={(e) => { if (e.key === "Enter") onEditSave(s.id); if (e.key === "Escape") onEditCancel(); }}
              autoFocus
            />
            <button onClick={() => onEditSave(s.id)} className="text-xs text-primary hover:underline shrink-0">Speichern</button>
            <button onClick={onEditCancel} className="text-xs text-muted-foreground hover:underline shrink-0">Abbrechen</button>
          </div>
        ) : (
          <div className="flex items-center gap-2 min-w-0">
            {hasFile && <FileText size={14} className="text-primary shrink-0" />}
            {link && !hasFile && !s.file_missing && <Globe size={14} className="text-primary shrink-0" aria-label="Internetquelle" />}
            {s.file_missing && <AlertTriangle size={14} className="text-amber-600 shrink-0" />}
            <h2 className="font-semibold break-words min-w-0 sm:truncate">{s.title}</h2>
            {s.created_by === user?.id && (
              <>
                <button
                  onClick={() => onEdit(s.id, s.title)}
                  title="Umbenennen"
                  aria-label={`„${s.title}“ umbenennen`}
                  className="text-muted-foreground hover:text-foreground p-1.5 shrink-0"
                >
                  <Pencil size={14} />
                </button>
                <button
                  onClick={() => setShowMove(!showMove)}
                  title="Verschieben"
                  aria-label={`„${s.title}“ verschieben`}
                  aria-expanded={showMove}
                  className="text-muted-foreground hover:text-foreground p-1.5 shrink-0"
                >
                  <FolderInput size={14} />
                </button>
              </>
            )}
          </div>
        )}
        {showMove && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground">Verschieben nach:</span>
            <button
              onClick={() => { onMove(s.id, null); setShowMove(false); }}
              aria-pressed={!s.folder_id}
              className={`text-xs px-2 py-1 rounded border ${!s.folder_id ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}
            >
              Hauptordner
            </button>
            {folders.map((f) => (
              <button
                key={f.id}
                onClick={() => { onMove(s.id, f.id); setShowMove(false); }}
                aria-pressed={s.folder_id === f.id}
                className={`text-xs px-2 py-1 rounded border ${s.folder_id === f.id ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}
              >
                {f.weg}
              </button>
            ))}
          </div>
        )}
        {s.content && <p className="text-sm text-muted-foreground mt-1 line-clamp-2">{s.content}</p>}
        <div className="flex flex-wrap gap-3 mt-2">
          {link && (
            <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
              <ExternalLink size={12} /> Link öffnen
            </a>
          )}
          {hasFile && kannVorschau(s) && (
            <button onClick={() => onPreview(s)} className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
              <Eye size={12} /> Vorschau
            </button>
          )}
          {hasFile && (
            <button onClick={() => onDownload(s)} className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
              <FileText size={12} /> Herunterladen{lesefassung && ` (${megabyte(s.file_size ?? 0)})`}
            </button>
          )}
          {hasFile && lesefassung && (
            <button onClick={() => onDownload(s, true)} className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
              <Smartphone size={12} /> Kleine Fassung ({megabyte(lesefassung.groesse)})
            </button>
          )}
          {auftraege.map((a) => a.fehler ? (
            <WischenWennErlaubt key={a.id} onWischen={a.createdBy === user?.id ? () => onAuftragVerwerfen(a.id) : undefined}>
              <span className="basis-full inline-flex flex-wrap items-center gap-1 text-xs text-amber-700">
                <AlertTriangle size={12} /> {seitenText(a.seiten)} {a.seiten.length > 1 ? "liessen" : "liess"} sich nicht ersetzen: {a.fehler}
                {a.createdBy === user?.id && (
                  <button onClick={() => onAuftragVerwerfen(a.id)} className="text-primary hover:underline">Ausblenden</button>
                )}
              </span>
            </WischenWennErlaubt>
          ) : (
            <span key={a.id} className="basis-full inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Loader2 size={12} className="animate-spin" /> {seitenText(a.seiten)} {a.seiten.length > 1 ? "werden" : "wird"} gerade ersetzt (meist in der nächsten halben Stunde).
            </span>
          ))}
          {neuFotografieren.length > 0 && (
            <WischenWennErlaubt onWischen={onVorschlagVerwerfen}>
              <span className="basis-full inline-flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-amber-700">
                <span className="inline-flex items-center gap-1"><Camera size={12} /> Neu fotografieren: {nachfotografierenText(neuFotografieren)}</span>
                {onNeuFotografieren && (
                  <button onClick={onNeuFotografieren} className="text-primary hover:underline">Jetzt fotografieren</button>
                )}
                {onVorschlagVerwerfen && (
                  <button onClick={onVorschlagVerwerfen} className="text-primary hover:underline">Ausblenden</button>
                )}
              </span>
            </WischenWennErlaubt>
          )}
          {s.file_missing && (
            <span className="inline-flex items-center gap-1 text-xs text-amber-700">
              Die Datei fehlt.
              {onAttach && (
                <label className="rounded-sm text-primary hover:underline cursor-pointer focus-within:outline-none focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2">
                  Nachreichen
                  <input
                    type="file"
                    className="sr-only"
                    onChange={(e) => {
                      const datei = e.target.files?.[0];
                      if (datei) onAttach(s, datei);
                      e.target.value = "";
                    }}
                  />
                </label>
              )}
            </span>
          )}
        </div>
      </div>
      {s.created_by === user?.id && (
        <button
          onClick={() => setLoeschenOffen(true)}
          title="Löschen"
          aria-label={`„${s.title}“ löschen`}
          className="text-muted-foreground hover:text-destructive p-1.5 shrink-0"
        >
          <Trash2 size={16} />
        </button>
      )}
    </div>
  );
};

export default Sources;
