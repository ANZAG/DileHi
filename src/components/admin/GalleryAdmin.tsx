import { useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  aendereGaleriebild, ladeGalerie, legeGaleriebildAn, loescheGaleriebild, websiteSchluessel,
} from "@/daten/website";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { Upload, Trash2, ChevronLeft, ChevronRight, Pencil, Check, X } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { convertToWebP } from "@/lib/imageConversion";
import { bildAblegen, bildEntfernen } from "@/lib/bildablage";

import { useKategorien } from "@/hooks/useKategorien";
import { fehlermeldung } from "@/lib/fehlermeldung";
import { useWegklappen } from "@/components/ui/wegklappen";

const IMAGES_PER_PAGE = 6;

interface GalleryImage {
  id: string;
  storage_path: string;
  alt_text: string;
  epoch: string;
  show_subtitle: boolean;
  fassungen?: number[];
  publicUrl: string;
}

const GalleryAdmin = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [uploading, setUploading] = useState(false);
  const kategorien = useKategorien();
  const [gewaehlt, setGewaehlt] = useState("");
  // Die Kategorien kommen erst nach dem ersten Aufbau; als Anfangswert von
  // `useState` bliebe die Wahl deshalb leer.
  const selectedEpoch = gewaehlt || kategorien[0]?.value || "";
  const [altText, setAltText] = useState("");
  // Ein leerer Alternativtext ist eine bewusste Wahl: Das Bild ist Schmuck und
  // wird von Vorlesesoftware übergangen. Ohne Häkchen ist er ein Versäumnis.
  const [nurSchmuck, setNurSchmuck] = useState(false);
  const [altFehlt, setAltFehlt] = useState(false);
  const altFeld = useRef<HTMLInputElement>(null);
  const altBereit = nurSchmuck || altText.trim() !== "";
  const [filterEpoch, setFilterEpoch] = useState("alle");
  const [page, setPage] = useState(0);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editAltText, setEditAltText] = useState("");
  const [editSchmuck, setEditSchmuck] = useState(false);
  const [editAltFehlt, setEditAltFehlt] = useState(false);
  const [loeschen, setLoeschen] = useState<string | null>(null);

  const { data: images = [], isLoading } = useQuery({
    queryKey: websiteSchluessel.galerie(),
    queryFn: async () => {
      const data = await ladeGalerie();
      return data.map((img) => {
        const { data: urlData } = supabase.storage.from("gallery").getPublicUrl(img.storage_path);
        return { ...img, publicUrl: urlData.publicUrl };
      });
    },
  });

  const filtered = filterEpoch === "alle" ? images : images.filter((img: GalleryImage) => img.epoch === filterEpoch);
  const totalPages = Math.max(1, Math.ceil(filtered.length / IMAGES_PER_PAGE));
  const currentPage = Math.min(page, totalPages - 1);
  const paged = filtered.slice(currentPage * IMAGES_PER_PAGE, (currentPage + 1) * IMAGES_PER_PAGE);

  const uploadImage = async (file: File) => {
    if (!user) return;
    setUploading(true);
    try {
      const webpFile = await convertToWebP(file);
      const path = `${Date.now()}_${webpFile.name}`;
      // Samt kleineren Fassungen für das Handy (src/lib/bildfassungen.mjs).
      const masse = await bildAblegen(path, webpFile);

      await legeGaleriebildAn({
        storage_path: path,
        ...masse,
        alt_text: nurSchmuck ? "" : altText.trim(),
        epoch: selectedEpoch,
        created_by: user.id,
      });

      queryClient.invalidateQueries({ queryKey: websiteSchluessel.galerie() });
      queryClient.invalidateQueries({ queryKey: websiteSchluessel.galerieDerBausteine() });
      setAltText("");
      setNurSchmuck(false);
      toast({ variant: "erfolg", title: "Bild hochgeladen" });
    } catch (err) {
      toast({ title: "Fehler", description: fehlermeldung(err), variant: "destructive" });
    }
    setUploading(false);
  };

  const updateEpoch = useMutation({
    mutationFn: ({ id, epoch }: { id: string; epoch: string }) => aendereGaleriebild(id, { epoch }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: websiteSchluessel.galerie() });
      queryClient.invalidateQueries({ queryKey: websiteSchluessel.galerieDerBausteine() });
    },
  });

  const updateShowSubtitle = useMutation({
    mutationFn: ({ id, show_subtitle }: { id: string; show_subtitle: boolean }) =>
      aendereGaleriebild(id, { show_subtitle }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: websiteSchluessel.galerie() });
      queryClient.invalidateQueries({ queryKey: websiteSchluessel.galerieDerBausteine() });
    },
  });

  const updateAltText = useMutation({
    mutationFn: ({ id, alt_text }: { id: string; alt_text: string }) => aendereGaleriebild(id, { alt_text }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: websiteSchluessel.galerie() });
      queryClient.invalidateQueries({ queryKey: websiteSchluessel.galerieDerBausteine() });
      setEditingId(null);
      toast({ variant: "erfolg", title: "Beschreibung aktualisiert" });
    },
    meta: { fehler: "Beschreibung nicht gespeichert" },
  });

  const { wegklappen, istWeg } = useWegklappen();
  const deleteImage = useMutation({
    mutationFn: async ({ id, storagePath, fassungen }: { id: string; storagePath: string; fassungen?: number[] }) => {
      // Erst der Eintrag: Lehnt die Datenbank ab, ist die Datei noch da.
      await loescheGaleriebild(id);
      await bildEntfernen(storagePath, fassungen);
    },
    onSuccess: (_, { id }) => {
      toast({ variant: "erfolg", title: "Bild gelöscht" });
      return wegklappen(id, () => Promise.all([
        queryClient.invalidateQueries({ queryKey: websiteSchluessel.galerie() }),
        queryClient.invalidateQueries({ queryKey: websiteSchluessel.galerieDerBausteine() }),
      ]));
    },
  });

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-serif text-lg font-semibold">Galerie</h2>
        <p className="text-sm text-muted-foreground max-w-prose">
          Bilder für die Galerie auf der Website. Beschreib kurz, was zu sehen ist – das lesen Suchmaschinen und Menschen, die sich Seiten vorlesen lassen. Sind Personen zu erkennen, brauchst du ihr Einverständnis.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 mb-4 items-end">
        <div className="flex-1 min-w-[150px]">
          <label htmlFor="gallery-alt" className="text-xs text-muted-foreground mb-1 block">Beschreibung</label>
          <input id="gallery-alt"
            ref={altFeld}
            value={altText}
            disabled={nurSchmuck}
            aria-invalid={altFehlt && !altBereit}
            aria-describedby={altFehlt && !altBereit ? "gallery-alt-fehlt" : undefined}
            onChange={(e) => { setAltText(e.target.value); setAltFehlt(false); }}
            placeholder={nurSchmuck ? "Keine – das Bild ist nur Schmuck" : "Was ist auf dem Bild zu sehen?"}
            className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm disabled:opacity-60 aria-[invalid=true]:border-destructive"
          />
        </div>
        <div>
          <label htmlFor="gallery-epoch" className="text-xs text-muted-foreground mb-1 block">Kategorie</label>
          <select id="gallery-epoch"
            value={selectedEpoch}
            onChange={(e) => setGewaehlt(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-3 text-sm"
          >
            {kategorien.map((e) => (
              <option key={e.value} value={e.value}>{e.label}</option>
            ))}
          </select>
        </div>
        {/* `hidden` nahm das Feld aus der Tabulatorreihenfolge: Mit der
            Tastatur war kein Bild hochzuladen. */}
        <label className="inline-flex items-center gap-2 px-4 py-2 text-sm rounded-md bg-primary text-primary-foreground hover:bg-primary/90 cursor-pointer h-9 focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2">
          <Upload size={14} />
          {uploading ? "Lädt …" : "Hochladen"}
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            disabled={uploading}
            onClick={(e) => {
              // Erst die Beschreibung, dann die Datei: Hinterher vergisst man sie.
              if (altBereit) return;
              e.preventDefault();
              setAltFehlt(true);
              altFeld.current?.focus();
            }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) uploadImage(file);
              e.target.value = "";
            }}
          />
        </label>
        <div className="basis-full flex items-center gap-2">
          <Checkbox
            id="gallery-schmuck"
            checked={nurSchmuck}
            onCheckedChange={(v) => { setNurSchmuck(!!v); setAltFehlt(false); }}
          />
          <label htmlFor="gallery-schmuck" className="text-xs text-muted-foreground cursor-pointer">
            Dieses Bild ist nur Schmuck (ohne Beschreibung, Vorlesesoftware überspringt es)
          </label>
        </div>
        {altFehlt && !altBereit && (
          <p id="gallery-alt-fehlt" role="alert" className="basis-full text-xs text-destructive">
            Bitte beschreibe kurz, was auf dem Bild zu sehen ist – oder hake an, dass es nur Schmuck ist.
          </p>
        )}
      </div>

      <div className="flex items-center gap-2 mb-4">
        <span className="text-xs text-muted-foreground">Filter:</span>
        <select
          value={filterEpoch}
          aria-label="Nach Kategorie filtern"
          onChange={(e) => { setFilterEpoch(e.target.value); setPage(0); }}
          className="h-8 rounded-md border border-input bg-background px-2 text-xs"
        >
          <option value="alle">Alle Kategorien</option>
          {kategorien.map((e) => (
            <option key={e.value} value={e.value}>{e.label}</option>
          ))}
        </select>
        <span className="text-xs text-muted-foreground ml-auto">
          {filtered.length} Bild{filtered.length !== 1 ? "er" : ""}
        </span>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Laden …</p>
      ) : filtered.length === 0 ? (
        <p className="text-sm text-muted-foreground">Hier sind noch keine Bilder. Lade oben das erste hoch und wähle die passende Kategorie.</p>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {paged.map((img: GalleryImage) => (
              <div
                key={img.id}
                className={`rounded-lg border overflow-hidden bg-background transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none ${istWeg(img.id) ? "opacity-0 scale-95" : ""}`}
              >
                <img src={img.publicUrl} alt={img.alt_text} className="w-full aspect-[4/3] object-cover" />
                <div className="p-2 space-y-2">
                  {editingId === img.id ? (
                    <div className="space-y-1">
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          value={editAltText}
                          disabled={editSchmuck}
                          onChange={(e) => { setEditAltText(e.target.value); setEditAltFehlt(false); }}
                          aria-label="Bildbeschreibung"
                          aria-invalid={editAltFehlt}
                          aria-describedby={editAltFehlt ? `alt-fehlt-${img.id}` : undefined}
                          className="flex-1 min-w-0 h-7 rounded border border-input bg-background px-2 text-xs disabled:opacity-60 aria-[invalid=true]:border-destructive"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!editSchmuck && !editAltText.trim()) {
                              setEditAltFehlt(true);
                              return;
                            }
                            updateAltText.mutate({ id: img.id, alt_text: editSchmuck ? "" : editAltText.trim() });
                          }}
                          className="p-1 text-primary hover:text-primary/80"
                          aria-label="Beschreibung übernehmen"
                          title="Speichern"
                        >
                          <Check size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="p-1 text-muted-foreground hover:text-foreground"
                          aria-label="Bearbeiten abbrechen"
                          title="Abbrechen"
                        >
                          <X size={14} />
                        </button>
                    </div>
                    <div className="flex items-center gap-2">
                      <Checkbox
                        id={`schmuck-${img.id}`}
                        checked={editSchmuck}
                        onCheckedChange={(v) => { setEditSchmuck(!!v); setEditAltFehlt(false); }}
                      />
                      <label htmlFor={`schmuck-${img.id}`} className="text-xs text-muted-foreground cursor-pointer">
                        Nur Schmuck
                      </label>
                    </div>
                    {editAltFehlt && (
                      <p id={`alt-fehlt-${img.id}`} role="alert" className="text-xs text-destructive">
                        Beschreibung fehlt – oder „Nur Schmuck“ anhaken.
                      </p>
                    )}
                    </div>
                  ) : (
                    <div className="flex items-center gap-1">
                      <p className={`text-xs truncate flex-1 ${img.alt_text ? "" : "italic text-muted-foreground"}`} title={img.alt_text || undefined}>
                        {img.alt_text || "Nur Schmuck, ohne Beschreibung"}
                      </p>
                      {/* Sechs Bilder je Seite: Ohne die Beschreibung hiesse
                          jeder Knopf gleich. */}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(img.id);
                          setEditAltText(img.alt_text || "");
                          setEditSchmuck(!img.alt_text);
                          setEditAltFehlt(false);
                        }}
                        className="p-1 text-muted-foreground hover:text-foreground"
                        aria-label={`Beschreibung von „${img.alt_text || "Bild ohne Beschreibung"}“ bearbeiten`}
                        title="Beschreibung bearbeiten"
                      >
                        <Pencil size={12} />
                      </button>
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <Checkbox
                      id={`subtitle-${img.id}`}
                      checked={img.show_subtitle}
                      onCheckedChange={(checked) => updateShowSubtitle.mutate({ id: img.id, show_subtitle: !!checked })}
                    />
                    <label htmlFor={`subtitle-${img.id}`} className="text-xs text-muted-foreground cursor-pointer">
                      Untertitel anzeigen
                    </label>
                  </div>
                  <div className="flex items-center gap-1">
                    <select
                      value={img.epoch}
                      aria-label={`Kategorie von „${img.alt_text || "Bild ohne Beschreibung"}“`}
                      onChange={(e) => updateEpoch.mutate({ id: img.id, epoch: e.target.value })}
                      className="flex-1 h-7 rounded border border-input bg-background px-1 text-xs"
                    >
                      {kategorien.map((e) => (
                        <option key={e.value} value={e.value}>{e.label}</option>
                      ))}
                    </select>
                    {/* Ein Klick auf den Papierkorb löschte Bild und Datei sofort. */}
                    <button
                      type="button"
                      onClick={() => setLoeschen(img.id)}
                      className="p-1 text-muted-foreground hover:text-destructive"
                      aria-label={`„${img.alt_text || "Bild ohne Beschreibung"}“ löschen`}
                      title="Löschen"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>

                  {loeschen === img.id && (
                    <div className="border-t pt-2 space-y-1.5">
                      <p className="text-xs text-destructive font-medium">
                        Bild wirklich löschen? Es verschwindet sofort von der Website und lässt sich nicht wiederherstellen.
                      </p>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            deleteImage.mutate({ id: img.id, storagePath: img.storage_path, fassungen: img.fassungen });
                            setLoeschen(null);
                          }}
                          className="px-2 py-1 rounded bg-destructive text-destructive-foreground text-xs font-medium"
                        >
                          Ja, löschen
                        </button>
                        <button
                          type="button"
                          onClick={() => setLoeschen(null)}
                          className="px-2 py-1 rounded border text-xs"
                        >
                          Abbrechen
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 mt-4">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                disabled={currentPage === 0}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-sm rounded-md border hover:bg-muted disabled:opacity-40"
              >
                <ChevronLeft size={14} /> Zurück
              </button>
              <span className="text-xs text-muted-foreground">
                Seite {currentPage + 1} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                disabled={currentPage >= totalPages - 1}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-sm rounded-md border hover:bg-muted disabled:opacity-40"
              >
                Weiter <ChevronRight size={14} />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default GalleryAdmin;
