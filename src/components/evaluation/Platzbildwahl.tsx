import { useEffect, useRef, useState } from "react";
import { Bereichswahl } from "@/components/ui/bereichswahl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Rueckfrage } from "@/components/ui/rueckfrage";
import { useToast } from "@/hooks/use-toast";
import { MapPin, Ruler, Trash2, Upload } from "lucide-react";
import { fehlermeldung } from "@/lib/fehlermeldung";
import { zahlAus } from "@/lib/geld";
import Kartenmassstab from "./Kartenmassstab";
import type { Platzbildablage } from "./platzbild";

interface Props {
  ablage: Platzbildablage;
  /** Worunter das Bild in der Ablage liegt. */
  mapImagePath?: string | null;
  /** Bildpunkte je Meter. */
  mapScale?: number | null;
  onChange: (patch: { map_image_path?: string | null; map_scale?: number | null }) => void;
  /** Ohne Rahmen und Überschrift, wo beides schon darum steht. */
  ohneRahmen?: boolean;
}

/** Punkt auf dem Bild, als Anteil von Breite und Höhe. */
interface Punkt {
  x: number;
  y: number;
}

const HOECHSTENS_MB = 10;
const meter = (n: number) => n.toFixed(0);

/**
 * Bild vom Platz hinter den Lagerplan legen und seine Größe festlegen: am
 * Maßstab, der an Karten hängt, oder an einer Strecke, deren Länge jemand kennt.
 */
export default function Platzbildwahl({ ablage, mapImagePath, mapScale, onChange, ohneRahmen = false }: Props) {
  const { toast } = useToast();
  const dateiwahl = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [fehlt, setFehlt] = useState(false);
  const [groesse, setGroesse] = useState<{ breite: number; hoehe: number } | null>(null);
  const [laedt, setLaedt] = useState(false);
  const [entfernen, setEntfernen] = useState(false);
  const [punkte, setPunkte] = useState<Punkt[]>([]);
  const [strecke, setStrecke] = useState("");
  const [weg, setWeg] = useState<"karte" | "strecke">("karte");
  const [misst, setMisst] = useState(false);

  useEffect(() => {
    setUrl(null);
    setFehlt(false);
    setGroesse(null);
    setPunkte([]);
    setStrecke("");
    setWeg("karte");
    setMisst(false);
    if (!mapImagePath) return;
    let abgebrochen = false;
    ablage.adresse(mapImagePath).then(
      (adresse) => { if (!abgebrochen) setUrl(adresse); },
      () => { if (!abgebrochen) setFehlt(true); },
    );
    return () => { abgebrochen = true; };
  }, [ablage, mapImagePath]);

  const melde = (title: string, description: string) => toast({ title, description, variant: "destructive" });

  const ladeHoch = async (datei?: File) => {
    if (!datei) return;
    if (!datei.type.startsWith("image/")) return melde("Das ist kein Bild", "Bitte wähle ein Foto oder einen Screenshot aus.");
    if (datei.size > HOECHSTENS_MB * 1024 * 1024) return melde("Das Bild ist zu groß", `Höchstens ${HOECHSTENS_MB} MB.`);
    setLaedt(true);
    try {
      const pfad = await ablage.lege(datei);
      // Der Maßstab gehört zum alten Bild; am neuen ergäbe er falsche Größen.
      onChange({ map_image_path: pfad, map_scale: null });
      // Erst jetzt weg damit: Scheitert das Ablegen, bleibt das alte Bild stehen.
      if (mapImagePath) await ablage.entferne(mapImagePath);
    } catch (err) {
      melde("Das Bild ließ sich nicht speichern", fehlermeldung(err));
    } finally {
      setLaedt(false);
      if (dateiwahl.current) dateiwahl.current.value = "";
    }
  };

  const entferne = async () => {
    setEntfernen(false);
    onChange({ map_image_path: null, map_scale: null });
    if (mapImagePath) await ablage.entferne(mapImagePath);
  };

  const setzePunkt = (e: React.MouseEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const punkt = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
    setPunkte((alt) => (alt.length >= 2 ? [punkt] : [...alt, punkt]));
  };

  const laengeImBild = punkte.length === 2 && groesse
    ? Math.hypot((punkte[1].x - punkte[0].x) * groesse.breite, (punkte[1].y - punkte[0].y) * groesse.hoehe)
    : 0;
  const gemessen = laengeImBild && zahlAus(strecke) > 0 ? laengeImBild / zahlAus(strecke) : 0;

  const uebernimm = (massstab: number) => {
    if (!(massstab > 0)) return;
    onChange({ map_scale: massstab });
    setPunkte([]);
    setStrecke("");
    setMisst(false);
  };

  const hatMassstab = typeof mapScale === "number" && mapScale > 0;
  const anleitung = punkte.length === 2
    ? "Daneben getippt? Einfach noch einmal tippen."
    : punkte.length === 1
      ? "Jetzt der zweite Punkt."
      : "Tippe zwei Punkte an, deren Abstand du kennst, etwa die Enden eines Zauns.";

  return (
    <div className={ohneRahmen ? "space-y-4" : "border rounded-lg p-4 mb-6 space-y-4"}>
      {!ohneRahmen && (
        <h2 className="font-semibold flex items-center gap-2 text-sm sm:text-base">
          <MapPin size={18} /> Bild vom Platz
        </h2>
      )}
      <input ref={dateiwahl} type="file" accept="image/*" className="hidden" aria-label="Bild vom Platz" onChange={(e) => ladeHoch(e.target.files?.[0])} />

      {!mapImagePath && (
        <p className="text-sm">Am besten ein Screenshot aus Google Maps, auf dem unten rechts der Maßstab zu sehen ist. Ein Luftbild oder eine Skizze geht auch.</p>
      )}

      {mapImagePath && !url && (
        <p className="text-sm text-muted-foreground">{fehlt ? "Das Bild ließ sich nicht laden. Wähle es bei Bedarf neu aus." : "Bild wird geladen…"}</p>
      )}
      {url && !groesse && (
        <img src={url} alt="" className="hidden" onLoad={(e) => setGroesse({ breite: e.currentTarget.naturalWidth, hoehe: e.currentTarget.naturalHeight })} />
      )}

      {url && groesse && hatMassstab && !misst && (
        <p className="text-sm">Das Bild zeigt <b>{meter(groesse.breite / mapScale)} × {meter(groesse.hoehe / mapScale)} m</b>.</p>
      )}

      {url && groesse && (misst || !hatMassstab) && (
        <Bereichswahl bereiche={[{ id: "karte", label: "Maßstab der Karte" }, { id: "strecke", label: "Bekannte Strecke" }]} aktiv={weg} onWechsel={setWeg} />
      )}
      {url && groesse && (misst || !hatMassstab) && weg === "karte" && <Kartenmassstab url={url} groesse={groesse} onMassstab={uebernimm} />}

      {url && groesse && (misst || !hatMassstab) && weg === "strecke" && (
        <>
          <p className="text-sm" aria-live="polite">{anleitung}</p>
          <div className="relative w-fit max-w-full cursor-crosshair" onClick={setzePunkt}>
            <img src={url} alt="Bild vom Platz" className="block max-w-full rounded-lg" style={{ maxHeight: "70vh" }} />
            <svg className="absolute inset-0 h-full w-full pointer-events-none" aria-hidden>
              {punkte.length === 2 && ["#fff", "#121212"].map((farbe, i) => (
                <line
                  key={farbe} stroke={farbe} strokeWidth={i ? 2 : 5}
                  x1={`${punkte[0].x * 100}%`} y1={`${punkte[0].y * 100}%`} x2={`${punkte[1].x * 100}%`} y2={`${punkte[1].y * 100}%`}
                />
              ))}
              {punkte.map((p, i) => <circle key={i} cx={`${p.x * 100}%`} cy={`${p.y * 100}%`} r={8} fill="#ffc124" stroke="#121212" strokeWidth={2} />)}
            </svg>
          </div>

          {punkte.length === 2 && (
            <form
              className="flex flex-wrap items-center gap-2 text-sm"
              onSubmit={(e) => { e.preventDefault(); uebernimm(gemessen); }}
            >
              <label htmlFor="platz-strecke">So weit liegen die Punkte auseinander:</label>
              <Input id="platz-strecke" inputMode="decimal" autoComplete="off" autoFocus className="w-24" value={strecke} onChange={(e) => setStrecke(e.target.value)} />
              <span>m</span>
              <Button type="submit" className="h-11" disabled={!gemessen}>Übernehmen</Button>
            </form>
          )}
        </>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" className="h-11" onClick={() => dateiwahl.current?.click()} disabled={laedt}>
          <Upload size={16} className="mr-1.5" /> {laedt ? "Wird gespeichert…" : mapImagePath ? "Anderes Bild" : "Bild auswählen"}
        </Button>
        {url && hatMassstab && (
          <Button type="button" variant="outline" className="h-11" onClick={() => setMisst(!misst)}>
            <Ruler size={16} className="mr-1.5" /> {misst ? "Doch nicht" : "Neu messen"}
          </Button>
        )}
        {mapImagePath && !entfernen && (
          <Button type="button" variant="ghost" className="h-11" onClick={() => setEntfernen(true)}>
            <Trash2 size={16} className="mr-1.5" /> Entfernen
          </Button>
        )}
      </div>
      {entfernen && (
        <Rueckfrage
          frage="Bild vom Platz entfernen?"
          hinweis="Die Zelte bleiben stehen, nur das Bild dahinter verschwindet."
          bestaetigen="Ja, entfernen"
          onBestaetigen={entferne}
          onAbbrechen={() => setEntfernen(false)}
        />
      )}
    </div>
  );
}
