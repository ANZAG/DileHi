import { useState, type ReactNode, type Ref } from "react";
import { Camera, Check, Maximize2, RotateCw, SlidersHorizontal } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import type { Zuschnitt } from "@/lib/scan/verarbeitungKern";

interface Props {
  video: Ref<HTMLVideoElement>;
  vorschau: Ref<HTMLCanvasElement>;
  buehne: Ref<HTMLDivElement>;
  /** Das Viereck über dem Kamerabild. */
  editor: ReactNode;
  laeuft: boolean;
  fehler: string | null;
  blitz: boolean;
  aufgenommen: boolean;
  randText: string | null;
  zuschnitt: Zuschnitt;
  onZuschnitt: (z: Zuschnitt) => void;
  automatisch: boolean;
  onAutomatisch: (an: boolean) => void;
  ausrichtung: boolean;
  onAusrichtung: (an: boolean) => void;
  /** Fehlt, wenn die Kamera die Schärfe nicht festhalten kann. */
  schaerfe?: { an: boolean; onWechsel: () => void };
  geraete: MediaDeviceInfo[];
  geraet: string;
  onGeraet: (id: string) => void;
  aufloesung: string;
  onAusloesen: () => void;
  onDrehen: () => void;
  onVollbild: () => void;
  auftrag?: { text: string; onAbbrechen?: () => void };
  warnung?: { text: string; onErsetzen: () => void; onSchliessen: () => void };
}

/**
 * Kamera in der Seite (am Rechner): Bild, Auslöser und was man ständig braucht.
 * Alles andere liegt hinter „Einstellungen“.
 */
export default function Kameraansicht(p: Props) {
  const [einstellungen, setEinstellungen] = useState(false);
  const { zuschnitt, onZuschnitt } = p;
  const schalter = (name: string, an: boolean, onChange: (an: boolean) => void, erklaerung?: string) => (
    <label className="schalterzeile"><span>{name}{erklaerung && <small>{erklaerung}</small>}</span><Switch checked={an} onCheckedChange={onChange} /></label>
  );

  return (
    <div className="kamera">
      {p.warnung && (
        <div className="scanmeldung">
          <span>{p.warnung.text}</span>
          <span className="taten"><button type="button" onClick={p.warnung.onErsetzen}>Neu aufnehmen</button><button type="button" onClick={p.warnung.onSchliessen}>So lassen</button></span>
        </div>
      )}
      {p.auftrag && (
        <div className="scanmeldung">
          <span>{p.auftrag.text}</span>
          {p.auftrag.onAbbrechen && <span className="taten"><button type="button" onClick={p.auftrag.onAbbrechen}>Abbrechen</button></span>}
        </div>
      )}
      <div ref={p.buehne} className={`kamerabild ${p.laeuft ? "" : "leer"}`}>
        <video ref={p.video} playsInline muted className="hidden" />
        <div className="relative">
          <canvas ref={p.vorschau} className={p.laeuft ? "block w-full h-auto" : "hidden"} />
          {p.laeuft && p.editor}
          {p.blitz && <div className="absolute inset-0 bg-white/85 pointer-events-none" />}
          {p.aufgenommen && <div className="aufgenommen"><span><Check size={24} aria-hidden /> Aufgenommen</span></div>}
        </div>
        {!p.laeuft && <p><Camera aria-hidden strokeWidth={1.4} />{p.fehler ? <>{p.fehler}<small>Fertige Bilder kannst du unten trotzdem übernehmen.</small></> : "Kamera wird geöffnet"}</p>}
        {p.laeuft && p.fehler && <p className="kamerahinweis">{p.fehler}</p>}
      </div>

      <div className="kameraleiste">
        <button type="button" className="knopf" title="Leertaste" onClick={p.onAusloesen} disabled={!p.laeuft}><Camera size={18} aria-hidden /> Aufnehmen</button>
        <div className="umschalter" role="group" aria-label="Seiten je Aufnahme">
          <button type="button" aria-pressed={!zuschnitt.doppelseite} onClick={() => onZuschnitt({ ...zuschnitt, doppelseite: false })}>Einzelseite</button>
          <button type="button" aria-pressed={zuschnitt.doppelseite} onClick={() => onZuschnitt({ ...zuschnitt, doppelseite: true })}>Doppelseite</button>
        </div>
        <span className="rechts">
          <button type="button" className="rund" aria-label="Bild drehen" title="Bild drehen" disabled={!p.laeuft} onClick={p.onDrehen}><RotateCw aria-hidden strokeWidth={1.7} /></button>
          <button type="button" className="rund" aria-label="Vollbild" title="Vollbild" disabled={!p.laeuft} onClick={p.onVollbild}><Maximize2 aria-hidden strokeWidth={1.7} /></button>
          <button type="button" className="rund" aria-label="Einstellungen" title="Einstellungen" aria-expanded={einstellungen} onClick={() => setEinstellungen(!einstellungen)}><SlidersHorizontal aria-hidden strokeWidth={1.7} /></button>
        </span>
      </div>
      {p.laeuft && p.randText && <p className="leise">{p.randText}</p>}

      {einstellungen && (
        <div className="kameraeinstellungen">
          {schalter("Nach dem Umblättern von selbst aufnehmen", p.automatisch, p.onAutomatisch, "Umblättern, Hand aus dem Bild, kurz warten")}
          {schalter("Rand des Buches selbst finden", zuschnitt.randAuto !== false, (an) => onZuschnitt({ ...zuschnitt, randAuto: an }))}
          {schalter("Finger am Rand entfernen", zuschnitt.finger !== false, (an) => onZuschnitt({ ...zuschnitt, finger: an }))}
          {schalter("Gewölbte Seiten glätten", zuschnitt.glaetten === true, (an) => onZuschnitt({ ...zuschnitt, glaetten: an }), "Lädt beim ersten Mal 32 MB und braucht dann gut eine Sekunde je Seite")}
          {schalter("Alles in Farbe", zuschnitt.farbig, (an) => onZuschnitt({ ...zuschnitt, farbig: an }), "Nur für Bildtafeln, Karten und Abbildungen erkennt die Seite selbst")}
          {schalter("Hilfslinie für gerade Zeilen", p.ausrichtung, p.onAusrichtung)}
          {p.schaerfe && schalter("Schärfe festhalten", p.schaerfe.an, p.schaerfe.onWechsel)}
          {p.geraete.length > 1 && (
            <label className="schalterzeile">Kamera
              <select value={p.geraet} onChange={(e) => p.onGeraet(e.target.value)}>
                <option value="">Standard</option>
                {p.geraete.map((d, i) => <option key={d.deviceId} value={d.deviceId}>{d.label || `Kamera ${i + 1}`}</option>)}
              </select>
            </label>
          )}
          {p.aufloesung && <p className="leise">Die Kamera liefert {p.aufloesung} Bildpunkte.</p>}
        </div>
      )}
    </div>
  );
}
