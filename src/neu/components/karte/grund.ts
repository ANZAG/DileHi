import L from "leaflet";
import grob from "@/neu/components/karte/umrisse.json";

/*
 * Herkunft der Umrisse. Alle liegen auf dem eigenen Server: Ein fremder
 * Kartendienst bekäme sonst bei jedem Aufruf die IP-Adresse des Mitglieds.
 *
 * Nachbarländer: Natural Earth, gemeinfrei.
 * Länder und Kreise: © GeoBasis-DE / BKG 2021, dl-de/by-2-0, vereinfacht.
 * Flüsse und Seen: © OpenStreetMap-Mitwirkende, ODbL, über Overture Maps.
 * Orte: GeoNames, CC BY 4.0.
 */

/** Ein Fluss mit den Stellen, an denen sein Name stehen kann: Breite, Länge, Neigung in Grad, ab welcher Vergrößerung. */
interface Fluss {
  name: string;
  linien: number[][][];
  schilder: number[][];
}

/** Umrisse in einer Genauigkeit; Kreise gibt es nur in der feinen. */
interface Umrisse {
  deutschland: number[][][][];
  hessen: number[][][][];
  laender: number[][][];
  kreise?: number[][][];
  seen: number[][][][];
  fluesse: Fluss[];
  /** Name, Breite, Länge, ab welcher Vergrößerung; die wichtigsten zuerst. */
  orte: [string, number, number, number][];
}

/** Ab dieser Vergrößerung lohnt die feine Zeichnung; vorher wäre sie nur mehr zu laden. */
const FEIN_AB = 8;

/** Ein Rechteck in Bildpunkten: links, oben, rechts, unten. */
export type Flaeche = [number, number, number, number];

const stoesstAn = (a: Flaeche, b: Flaeche) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

const grobe = grob as unknown as Umrisse & { nachbarn: number[][][][] };

/** Zeichnet eine Genauigkeit: erst die Flächen, darüber Wasser und Grenzen. */
function zeichne(u: Umrisse): L.LayerGroup {
  const ebene = L.layerGroup();
  const flaeche = (coordinates: number[][][][], className: string) =>
    L.geoJSON({ type: "MultiPolygon", coordinates } as never, { interactive: false, style: { className } }).addTo(ebene);
  const linie = (coordinates: number[][][], className: string) =>
    L.geoJSON({ type: "MultiLineString", coordinates } as never, { interactive: false, style: { className } }).addTo(ebene);

  flaeche(u.deutschland, "land heimat");
  flaeche(u.hessen, "land hessen");
  if (u.kreise) linie(u.kreise, "kreisgrenze");
  linie(u.laender, "landesgrenze");
  for (const f of u.fluesse) linie(f.linien, "fluss");
  flaeche(u.seen, "see");
  return ebene;
}

/**
 * Legt Land, Grenzen, Flüsse und Ortsnamen unter die Markierungen.
 *
 * Je näher man kommt, desto mehr steht auf der Karte: Ab `FEIN_AB` kommen
 * genauere Umrisse, Kreisgrenzen und kleinere Orte dazu.
 *
 * @param belegt Orte mit eigener Markierung; ihr Name steht dort schon.
 * @param markierungen Liefert, welche Flächen die Markierungen samt ihren Namen gerade bedecken.
 * @returns Zeichnet die Beschriftung neu, etwa nachdem sich Markierungen verschoben haben.
 */
export function legeGrund(map: L.Map, belegt: Set<string>, markierungen: () => Flaeche[]): () => void {
  L.geoJSON({ type: "MultiPolygon", coordinates: grobe.nachbarn } as never, { interactive: false, style: { className: "land" } }).addTo(map);

  let fein: Umrisse | null = null;
  let feineEbene: L.LayerGroup | null = null;
  const grobeEbene = zeichne(grobe).addTo(map);
  const beschriftung = L.layerGroup().addTo(map);

  const beschrifte = () => {
    beschriftung.clearLayers();
    const zoom = map.getZoom();
    const u = zoom >= FEIN_AB && fein ? fein : grobe;
    const sicht = map.getBounds().pad(0.1);
    const besetzt = markierungen();
    const setze = (lat: number, lng: number, flaeche: (p: L.Point) => Flaeche, klasse: string, html: string) => {
      if (!sicht.contains([lat, lng])) return;
      const f = flaeche(map.latLngToLayerPoint([lat, lng]));
      if (besetzt.some((b) => stoesstAn(b, f))) return;
      besetzt.push(f);
      L.marker([lat, lng], { interactive: false, keyboard: false, icon: L.divIcon({ className: klasse, html, iconSize: [0, 0] }) }).addTo(beschriftung);
    };
    const ort = ([name, lat, lng, ab]: Umrisse["orte"][number]) => {
      if (zoom < ab || belegt.has(name)) return;
      const breite = name.length * 7.2 + 12;
      setze(lat, lng, (p) => [p.x - 5, p.y - 11, p.x + breite, p.y + 11], "stadt", `<span>${name}</span>`);
    };
    // Die großen Städte zuerst, dann die Flüsse: Kleinere Orte weichen beiden.
    const grosse = u.orte.filter((o) => o[3] < 7);
    grosse.forEach(ort);
    for (const f of u.fluesse) {
      // Ein Name je Fluss genügt, sonst steht er auf einem Bild dreimal.
      for (const [lat, lng, grad, ab] of [...f.schilder].reverse()) {
        if (zoom < ab || !sicht.contains([lat, lng])) continue;
        const halb = f.name.length * 4 + 4;
        const quer = Math.abs(Math.cos((grad * Math.PI) / 180)) * halb + 8;
        const hoch = Math.abs(Math.sin((grad * Math.PI) / 180)) * halb + 8;
        setze(lat, lng, (p) => [p.x - quer, p.y - hoch, p.x + quer, p.y + hoch], "flussname", `<span style="--grad:${grad}deg">${f.name}</span>`);
        break;
      }
    }
    u.orte.filter((o) => o[3] >= 7).forEach(ort);
  };

  const wechsle = () => {
    const nah = map.getZoom() >= FEIN_AB;
    if (nah && !fein) {
      import("@/neu/components/karte/umrisseFein.json").then(
        (m) => {
          fein = m.default as unknown as Umrisse;
          feineEbene = zeichne(fein);
          wechsle();
        },
        // Ohne die feinen Umrisse bleibt die Karte benutzbar, nur gröber.
        () => undefined,
      );
    }
    const zeigeFein = nah && !!feineEbene;
    if (feineEbene && map.hasLayer(feineEbene) !== zeigeFein) map[zeigeFein ? "addLayer" : "removeLayer"](feineEbene);
    if (map.hasLayer(grobeEbene) === zeigeFein) map[zeigeFein ? "removeLayer" : "addLayer"](grobeEbene);
    beschrifte();
  };
  map.on("zoomend", wechsle);
  map.on("moveend", beschrifte);
  return wechsle;
}
