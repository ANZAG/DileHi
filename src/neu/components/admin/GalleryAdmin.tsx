import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Trash2, X } from "lucide-react";
import { galerieAdresse } from "@/daten/ablage";
import { aendereGaleriebild, ladeGalerie, legeGaleriebildAn, loescheGaleriebild, websiteSchluessel } from "@/daten/website";
import { useAuth } from "@/hooks/useAuth";
import { useKategorien } from "@/hooks/useKategorien";
import { useToast } from "@/hooks/use-toast";
import { Rueckfrage } from "@/components/ui/rueckfrage";
import { Switch } from "@/components/ui/switch";
import { convertToWebP } from "@/lib/imageConversion";
import { bildAblegen, bildEntfernen } from "@/lib/bildablage";

type Bild = Awaited<ReturnType<typeof ladeGalerie>>[number] & { adresse: string };
type Angaben = { alt_text: string; epoch: string; show_subtitle: boolean; schmuck: boolean };

const JE_SCHUB = 24;

/**
 * Bilder der öffentlichen Galerie: nach Kategorie gefiltert, als ruhiges Raster.
 * Ein Klick auf ein Bild öffnet es mit allen Angaben an Ort und Stelle.
 */
export default function GalleryAdmin() {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const kategorien = useKategorien();
  const [filter, setFilter] = useState("");
  const [offen, setOffen] = useState<string | null>(null);
  const [neu, setNeu] = useState<File | null>(null);
  const [zeige, setZeige] = useState(JE_SCHUB);

  const { data: bilder = [], isLoading } = useQuery({
    queryKey: websiteSchluessel.galerie(),
    queryFn: async () => (await ladeGalerie()).map((b): Bild => ({ ...b, adresse: galerieAdresse(b.storage_path) })),
  });
  const gefiltert = filter ? bilder.filter((b) => b.epoch === filter) : bilder;
  const auffrischen = () => Promise.all([websiteSchluessel.galerie(), websiteSchluessel.galerieDerBausteine()].map((queryKey) => qc.invalidateQueries({ queryKey })));
  const felder = (a: Angaben) => ({ alt_text: a.schmuck ? "" : a.alt_text.trim(), epoch: a.epoch, show_subtitle: a.show_subtitle });

  const lade = useMutation({
    mutationFn: async ({ datei, angaben }: { datei: File; angaben: Angaben }) => {
      const webp = await convertToWebP(datei);
      const pfad = `${Date.now()}_${webp.name}`;
      const masse = await bildAblegen(pfad, webp);
      await legeGaleriebildAn({ storage_path: pfad, ...masse, ...felder(angaben), created_by: user!.id });
    },
    onSuccess: async () => { await auffrischen(); setNeu(null); toast({ variant: "erfolg", title: "Bild hochgeladen" }); },
    meta: { fehler: "Nicht hochgeladen" },
  });
  const aendere = useMutation({
    mutationFn: ({ id, angaben }: { id: string; angaben: Angaben }) => aendereGaleriebild(id, felder(angaben)),
    onSuccess: async () => { await auffrischen(); setOffen(null); toast({ variant: "erfolg", title: "Gespeichert" }); },
    meta: { fehler: "Nicht gespeichert" },
  });
  const loesche = useMutation({
    mutationFn: async (b: Bild) => {
      // Erst der Eintrag: Lehnt die Datenbank ab, ist die Datei noch da.
      await loescheGaleriebild(b.id);
      await bildEntfernen(b.storage_path, b.fassungen);
    },
    onSuccess: async () => { await auffrischen(); setOffen(null); toast({ variant: "erfolg", title: "Bild gelöscht" }); },
    meta: { fehler: "Nicht gelöscht" },
  });

  if (isLoading) return null;
  return (
    <div className="bilderpflege">
      <div className="kopf-reihe">
        <div className="pillen" role="group" aria-label="Kategorie">
          {[{ value: "", label: "Alle" }, ...kategorien].map((k) => (
            <button key={k.value} type="button" aria-pressed={filter === k.value} onClick={() => { setFilter(k.value); setOffen(null); setZeige(JE_SCHUB); }}>
              {k.label} <small>{k.value ? bilder.filter((b) => b.epoch === k.value).length : bilder.length}</small>
            </button>
          ))}
        </div>
        <label className="knopf"><ImagePlus size={20} aria-hidden />Bild hochladen
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => { setNeu(e.target.files?.[0] ?? null); setOffen(null); e.target.value = ""; }} />
        </label>
      </div>

      {neu && (
        <Bildformular key={neu.name + neu.lastModified} datei={neu} kategorien={kategorien} knopf="Hochladen" laeuft={lade.isPending}
          anfang={{ alt_text: "", epoch: filter || kategorien[0]?.value || "", show_subtitle: false, schmuck: false }}
          onFertig={(angaben) => lade.mutate({ datei: neu, angaben })} onZu={() => setNeu(null)} />
      )}

      {gefiltert.length === 0 && !neu && <p className="erklaert">In dieser Kategorie sind noch keine Bilder.</p>}
      <ul className="bilderraster">
        {gefiltert.slice(0, zeige).map((b) => offen === b.id ? (
          <li key={b.id} className="gross">
            <Bildformular adresse={b.adresse} kategorien={kategorien} knopf="Speichern" laeuft={aendere.isPending || loesche.isPending}
              anfang={{ alt_text: b.alt_text ?? "", epoch: b.epoch, show_subtitle: b.show_subtitle, schmuck: !b.alt_text }}
              onFertig={(angaben) => aendere.mutate({ id: b.id, angaben })} onZu={() => setOffen(null)} onLoeschen={() => loesche.mutate(b)} />
          </li>
        ) : (
          <li key={b.id}>
            <button type="button" onClick={() => { setOffen(b.id); setNeu(null); }} aria-label={`„${b.alt_text || "Bild ohne Beschreibung"}“ bearbeiten`}>
              <img src={b.adresse} alt="" loading="lazy" />
              <span className={b.alt_text ? "" : "leer-text"}>{b.alt_text || "Ohne Beschreibung"}</span>
              {!filter && <small>{kategorien.find((k) => k.value === b.epoch)?.label ?? b.epoch}</small>}
            </button>
          </li>
        ))}
      </ul>
      {gefiltert.length > zeige && <button type="button" className="knopf hell mehr" onClick={() => setZeige(zeige + JE_SCHUB)}>Weitere Bilder zeigen</button>}
    </div>
  );
}

/** Ein Bild groß, daneben seine Angaben. */
function Bildformular({ datei, adresse, anfang, kategorien, knopf, laeuft, onFertig, onZu, onLoeschen }: {
  /** Noch nicht hochgeladenes Bild; sonst `adresse`. */
  datei?: File; adresse?: string; anfang: Angaben; kategorien: { value: string; label: string }[]; knopf: string; laeuft: boolean;
  onFertig: (a: Angaben) => void; onZu: () => void; onLoeschen?: () => void;
}) {
  const [a, setA] = useState(anfang);
  const [fehlt, setFehlt] = useState(false);
  const [loeschen, setLoeschen] = useState(false);
  const vorschau = useMemo(() => (datei ? URL.createObjectURL(datei) : undefined), [datei]);
  useEffect(() => () => { if (vorschau) URL.revokeObjectURL(vorschau); }, [vorschau]);
  return (
    <form className="angabe-offen bildformular" onKeyDown={(e) => e.key === "Escape" && onZu()} onSubmit={(e) => {
      e.preventDefault();
      if (!a.schmuck && !a.alt_text.trim()) return setFehlt(true);
      onFertig(a);
    }}>
      <img src={vorschau ?? adresse} alt="" />
      <button type="button" className="zu" aria-label="Schließen" onClick={onZu}><X size={22} aria-hidden /></button>
      <div className="angabe-felder">
        <label><span className="feldname">Was ist zu sehen?</span>
          <textarea rows={2} autoFocus={!!datei} disabled={a.schmuck} value={a.schmuck ? "" : a.alt_text} aria-invalid={fehlt} placeholder={a.schmuck ? "Keine Beschreibung nötig" : ""}
            onChange={(e) => { setA({ ...a, alt_text: e.target.value }); setFehlt(false); }} />
          {fehlt ? <small className="rot" role="alert">Bitte kurz beschreiben oder unten „Nur Schmuck“ einschalten.</small> : <small>Für Suchmaschinen und Menschen, die sich die Seite vorlesen lassen.</small>}
        </label>
        <div><span className="feldname">Kategorie</span>
          <div className="pillen" role="group" aria-label="Kategorie">
            {kategorien.map((k) => <button key={k.value} type="button" aria-pressed={a.epoch === k.value} onClick={() => setA({ ...a, epoch: k.value })}>{k.label}</button>)}
          </div>
        </div>
        <div>
          <label className="schalterzeile">Beschreibung als Untertitel zeigen<Switch checked={a.show_subtitle && !a.schmuck} disabled={a.schmuck} onCheckedChange={(v) => setA({ ...a, show_subtitle: v })} /></label>
          <label className="schalterzeile">Nur Schmuck, wird nicht vorgelesen<Switch checked={a.schmuck} onCheckedChange={(v) => { setA({ ...a, schmuck: v }); setFehlt(false); }} /></label>
        </div>
        {datei && <p>Sind Personen zu erkennen, brauchst du ihr Einverständnis.</p>}
        {loeschen
          ? <Rueckfrage frage="Bild löschen?" hinweis="Es verschwindet sofort von der Website und lässt sich nicht wiederherstellen." beschaeftigt={laeuft} onBestaetigen={onLoeschen!} onAbbrechen={() => setLoeschen(false)} />
          : <div className="angabe-taten">
              <button type="submit" className="knopf" disabled={laeuft}>{laeuft ? "Einen Moment" : knopf}</button>
              {onLoeschen && <button type="button" className="still" onClick={() => setLoeschen(true)}><Trash2 size={18} aria-hidden />Löschen</button>}
            </div>}
      </div>
    </form>
  );
}
