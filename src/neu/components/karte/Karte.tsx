import { useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from "react";
import { Minus, Plus } from "lucide-react";
import { LngLatBounds, Map as Landkarte, Marker, setWorkerUrl, type GeoJSONSource } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import rechnerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { buendle, type Buendel, type KartenOrt } from "@/neu/components/karte/buendel";
import { grundname } from "@/neu/components/karte/orte";
import { DECKE, EIGENE_NAMEN, KACHELN_AB, kartenstil, MARKEN, OSM } from "@/neu/components/karte/stil";

setWorkerUrl(rechnerUrl);

const EUROPA = new LngLatBounds([-25, 34], [45, 71.5]);
const DEUTSCHLAND: [[number, number], [number, number]] = [[5.9, 47.3], [15, 54.9]];

/** So nah zeigt die Karte einen Ort, den man in der Liste antippt: der Ort mit seinen Nachbarn. */
const ORTSNAEHE = 10;

/** Die Kacheln reichen bis Stufe 14; eine Stufe darüber hinaus bleiben die Linien scharf. */
const GANZ_NAH = 16;

const KALENDER = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="3"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>';

const schluesselVon = (b: Buendel) => `${b.art}:${b.orte.map((o) => o.schluessel).join("+")}`;

/** Was ein Bildschirmleser zu einer Markierung sagt. */
function ansage({ art, orte, zahl }: Buendel): string {
  if (art === "termin") return orte.flatMap((o) => o.termine.map((t) => t.title)).join(", ");
  return `${orte.map((o) => o.name).join(", ")}: ${zahl} ${zahl === 1 ? "Mitglied" : "Mitglieder"}`;
}

/** Eine runde Markierung mit Zahl oder Kalender; mit 44 px bleibt sie am Handy treffbar. */
function zeichen(b: Buendel): HTMLButtonElement {
  const knopf = document.createElement("button");
  knopf.type = "button";
  knopf.className = `ortsmarke marke-${b.art}`;
  knopf.setAttribute("aria-label", ansage(b));
  knopf.innerHTML = `<i>${b.art === "termin" ? KALENDER + (b.zahl > 1 ? `<b>${b.zahl}</b>` : "") : b.zahl}</i>`;
  return knopf;
}

export interface KartenGriff {
  /** Rückt einen Ort in die Mitte. */
  zeige: (o: KartenOrt) => void;
}

interface Props {
  /** Steuert die Karte von außen, etwa aus der Liste daneben. */
  griff?: Ref<KartenGriff>;
  orte: KartenOrt[];
  gewaehlt: KartenOrt[];
  /** Bekommt alle Orte einer angetippten Markierung; leer, wenn sie schon gewählt war. */
  waehle: (orte: KartenOrt[]) => void;
  dunkel: boolean;
  /** Knöpfe, die auf der Karte liegen. */
  children?: ReactNode;
}

/**
 * Die Landkarte mit Wohnorten und Veranstaltungen.
 *
 * Gezeichnet wird auf der Grafikkarte, gerechnet in einem eigenen Thread: So
 * bleibt das Zoomen auch auf dem Handy flüssig.
 */
export default function Karte({ griff, orte, gewaehlt, waehle, dunkel, children }: Props) {
  const feld = useRef<HTMLDivElement>(null);
  const karte = useRef<Landkarte | null>(null);
  const marken = useRef(new Map<string, { marke: Marker; buendel: Buendel }>());
  const [ohneBild, setOhneBild] = useState(false);

  // Die Ereignisse der Karte leben länger als ein Rendern und brauchen den jeweils neuesten Stand.
  const stand = useRef({ gewaehlt, waehle });
  stand.current = { gewaehlt, waehle };

  const faerbe = () => {
    for (const { marke, buendel } of marken.current.values()) {
      marke.getElement().classList.toggle("gewaehlt", buendel.orte.some((o) => stand.current.gewaehlt.some((g) => g.schluessel === o.schluessel)));
    }
  };
  useEffect(faerbe, [gewaehlt]);

  const stilJetzt = () => {
    const farben = getComputedStyle(feld.current!);
    return kartenstil((name) => farben.getPropertyValue(name).trim(), [...new Set(orte.flatMap((o) => [o.name, grundname(o.name)]))]);
  };

  useEffect(() => {
    const el = feld.current!;
    let map: Landkarte;
    try {
      map = new Landkarte({
        container: el,
        style: stilJetzt(),
        attributionControl: false,
        maxZoom: GANZ_NAH,
        maxBounds: [[-40, 28], [60, 74]],
        bounds: orte.reduce((g, o) => g.extend([o.lng, o.lat]), new LngLatBounds(DEUTSCHLAND)),
        fitBoundsOptions: { padding: 24 },
        // Norden bleibt oben: Eine gedrehte Karte findet niemand wieder zurück.
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        fadeDuration: 150,
        locale: { "Map.Title": "Karte" },
      });
    } catch (fehler) {
      // Ohne Grafikbeschleunigung geht es nicht; die Listen zeigen dasselbe.
      console.warn("Die Karte lässt sich nicht zeichnen:", fehler);
      setOhneBild(true);
      return;
    }
    karte.current = map;
    map.touchZoomRotate.disableRotation();
    map.keyboard.disableRotation();
    map.setMinZoom(map.cameraForBounds(EUROPA)?.zoom ?? 2);
    const gezeigt = marken.current;

    const setzeMarken = () => {
      const buendel = buendle(orte, map.getZoom());
      const gebraucht = new Set(buendel.map(schluesselVon));
      for (const [k, { marke }] of gezeigt) {
        if (gebraucht.has(k)) continue;
        marke.remove();
        gezeigt.delete(k);
      }
      for (const b of buendel) {
        const k = schluesselVon(b);
        let eintrag = gezeigt.get(k);
        if (!eintrag) {
          const element = zeichen(b);
          element.addEventListener("click", () => tippe(b));
          eintrag = { marke: new Marker({ element }).setLngLat([b.lng, b.lat]).addTo(map), buendel: b };
          gezeigt.set(k, eintrag);
        }
        eintrag.marke.setOffset(b.versatz);
      }
      faerbe();
      map.getSource<GeoJSONSource>(MARKEN)?.setData({
        type: "FeatureCollection",
        features: buendel.map((b) => ({
          type: "Feature",
          geometry: { type: "Point", coordinates: [b.lng, b.lat] },
          properties: { name: b.art === "mitglied" && b.orte.length === 1 ? b.orte[0].name : "", versatz: b.versatz },
        })),
      });
    };

    const tippe = (b: Buendel) => {
      const grenzen = b.orte.reduce((g, o) => g.extend([o.lng, o.lat]), new LngLatBounds());
      const ziel = b.orte.length > 1 ? map.cameraForBounds(grenzen, { padding: 90, maxZoom: GANZ_NAH }) : undefined;
      // Trennt auch die größte Vergrößerung die Orte nicht, zeigt die Leiste sie zusammen.
      if (ziel?.zoom && buendle(b.orte, ziel.zoom).length > 1) return map.easeTo({ ...ziel, duration: 900 });
      const schon = b.orte.some((o) => stand.current.gewaehlt.some((g) => g.schluessel === o.schluessel));
      stand.current.waehle(schon ? [] : b.orte);
    };

    // Halbe Stufen reichen: Häufiger neu zu bündeln, kostet Rechenzeit und lässt die Zeichen springen.
    const stufe = () => Math.round(map.getZoom() * 2);
    let zuletzt = stufe();
    map.on("zoom", () => {
      if (stufe() === zuletzt) return;
      zuletzt = stufe();
      setzeMarken();
    });
    map.on("zoomend", setzeMarken);

    // Der Platzhalter ist so groß wie eine Markierung, aber durchsichtig.
    const leer = () => {
      if (!map.hasImage("platz")) map.addImage("platz", { width: 40, height: 40, data: new Uint8Array(40 * 40 * 4) });
    };
    map.on("styleimagemissing", leer);
    map.once("style.load", () => {
      leer();
      setzeMarken();
    });

    // Die eigenen Umrisse bleiben stehen, bis die genauen zum ersten Mal da sind:
    // So wird die Karte beim Hineinzoomen nicht leer.
    let genau = false;
    map.on("sourcedata", (e) => {
      if (!genau && OSM.includes(e.sourceId) && map.getZoom() >= KACHELN_AB && map.isSourceLoaded(e.sourceId)) {
        genau = true;
        map.setPaintProperty(DECKE, "background-opacity", 1);
      }
    });
    let gemeldet = false;
    map.on("error", (e) => {
      // Fehlt nur eine einzelne Kachel, bleibt es bei der Karte, wie sie ist.
      if (genau || gemeldet) return;
      gemeldet = true;
      console.warn("Karte von OpenStreetMap nicht erreichbar:", e.error?.message);
      for (const ebene of EIGENE_NAMEN) map.setLayerZoomRange(ebene, 0, 24);
    });

    // Das Rad gehört der Seite, bis man die Karte anfasst; mit Strg oder zwei Fingern auf dem Touchpad zoomt es immer.
    let angefasst = false;
    const rahmen = el.parentElement!;
    const rad = (e: WheelEvent) => {
      if (!angefasst && !e.ctrlKey) e.stopPropagation();
    };
    const fasseAn = () => (angefasst = true);
    const lasseLos = () => (angefasst = false);
    rahmen.addEventListener("wheel", rad, { capture: true, passive: true });
    rahmen.addEventListener("pointerdown", fasseAn);
    rahmen.addEventListener("pointerleave", lasseLos);

    return () => {
      rahmen.removeEventListener("wheel", rad, { capture: true });
      rahmen.removeEventListener("pointerdown", fasseAn);
      rahmen.removeEventListener("pointerleave", lasseLos);
      gezeigt.clear();
      map.remove();
      karte.current = null;
    };
    // Die Farben wechselt der nächste Effekt, ohne die Karte neu aufzubauen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orte]);

  const ersterTon = useRef(dunkel);
  useEffect(() => {
    if (ersterTon.current === dunkel) return;
    ersterTon.current = dunkel;
    const map = karte.current;
    if (!map) return;
    const daten = map.getStyle().sources[MARKEN];
    const deckt = map.getPaintProperty(DECKE, "background-opacity");
    const stil = stilJetzt();
    stil.sources[MARKEN] = daten;
    map.setStyle(stil);
    map.setPaintProperty(DECKE, "background-opacity", deckt);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dunkel]);

  useImperativeHandle(griff, () => ({
    zeige: (o) => {
      const map = karte.current;
      if (map) {
        const ziel = { center: { lng: o.lng, lat: o.lat }, zoom: Math.max(map.getZoom(), ORTSNAEHE) };
        // Liegt der Ort außerhalb des Bildes, würde eine Fahrt dorthin nur Kacheln laden, die niemand ansieht.
        if (map.getBounds().contains(ziel.center)) map.easeTo({ ...ziel, duration: 900 });
        else map.jumpTo(ziel);
      }
      feld.current?.scrollIntoView({ block: "center", behavior: "smooth" });
    },
  }));

  return (
    <div className="kartenrahmen">
      <div
        ref={feld}
        role="region"
        aria-label="Karte der Wohnorte und Veranstaltungen; dieselben Angaben stehen auch als Liste auf der Seite"
        className="kartenfeld"
      />
      {ohneBild ? (
        <p className="ohne-karte">Dein Browser kann die Karte nicht zeichnen. Alle Orte stehen in der Liste.</p>
      ) : (
        <>
          {children}
          <div className="zoom">
            <button type="button" className="rund" onClick={() => karte.current?.zoomIn()} aria-label="Vergrößern"><Plus size={20} /></button>
            <button type="button" className="rund" onClick={() => karte.current?.zoomOut()} aria-label="Verkleinern"><Minus size={20} /></button>
          </div>
        </>
      )}
    </div>
  );
}
