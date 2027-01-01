import L from "leaflet";
import grob from "@/neu/components/karte/umrisse.json";

/*
 * Herkunft der Umrisse. Alle liegen auf dem eigenen Server: Ein fremder
 * Kartendienst bekäme sonst bei jedem Aufruf die IP-Adresse des Mitglieds.
 *
 * Deutsche Länder und Kreise: © GeoBasis-DE / BKG 2021, dl-de/by-2-0, vereinfacht.
 * Staaten und Regionen Europas, Flüsse und Seen: © OpenStreetMap-Mitwirkende,
 * ODbL, über Overture Maps, vereinfacht.
 * Land außerhalb Europas: Natural Earth, gemeinfrei.
 * Orte: GeoNames, CC BY 4.0.
 */

/**
 * Eine Linie in Tausendstel Grad, Länge und Breite im Wechsel: erst der
 * Anfang, danach nur der Schritt zum jeweils nächsten Punkt. Das braucht ein
 * Drittel der Größe voller Koordinaten.
 */
type Kette = number[];

/** Ein Fluss mit den Stellen, an denen sein Name stehen kann: Breite, Länge, Neigung in Grad, ab welcher Vergrößerung, in Deutschland (1) oder nicht (0). */
interface Fluss {
  name: string;
  linien: Kette[];
  schilder: number[][];
}

/** Name, Breite, Länge, ab welcher Vergrößerung; die wichtigsten zuerst. */
type Ort = [string, number, number, number];

/** Deutschland in einer Genauigkeit; Kreise gibt es nur in der feinen. */
interface Deutschland {
  deutschland: number[][][][];
  hessen: number[][][][];
  laender: number[][][];
  kreise?: number[][][];
  orte: Ort[];
}

interface Gewaesser {
  seen: Kette[][];
  fluesse: Fluss[];
}

/** Ein Staat in einer Genauigkeit; jede gemeinsame Grenze steht nur bei einem der beiden Nachbarn. */
interface Staat {
  land: Kette[][];
  grenzen: Kette[];
  regionen?: Kette[];
}

interface Grobe extends Deutschland, Gewaesser {
  /** Afrika und der Osten, damit Europa nicht im Meer schwimmt. */
  fern: Kette[][];
  /** Streifen unter der deutschen Grenze: Die Nachbarn kommen aus einer anderen Quelle, sonst klafft dort eine Lücke. */
  saum: Kette[][];
  /** Je Länderkürzel; `rahmen` nennt Süd, West, Nord, Ost. */
  europa: Record<string, Staat & { rahmen: [number, number, number, number] }>;
  laendernamen: Ort[];
  orteEuropa: Ort[];
}

type FeinesEuropa = Gewaesser & { orte: Ort[] };

/** Ab dieser Vergrößerung lohnen feinere Küsten, kleinere Flüsse und Städte; vorher wären sie nur mehr zu laden. */
const EUROPA_FEIN_AB = 6.5;

/** Ab hier kommen in Deutschland die Kreise und kleinere Orte dazu. */
const DEUTSCHLAND_FEIN_AB = 8;

/** So weit reicht die Karte. */
export const EUROPA = L.latLngBounds([[34, -25], [71.5, 45]]);

/** Jedes Land in einer eigenen Datei: Geladen wird nur, was gerade zu sehen ist. */
const STAATEN = import.meta.glob<{ default: unknown }>("./laender/*.json");

/** Ein Rechteck in Bildpunkten: links, oben, rechts, unten. */
export type Flaeche = [number, number, number, number];

const stoesstAn = (a: Flaeche, b: Flaeche) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

const grobe = grob as unknown as Grobe;

function entpacke(kette: Kette): L.LatLngTuple[] {
  const punkte: L.LatLngTuple[] = [];
  let lng = 0;
  let lat = 0;
  for (let i = 0; i < kette.length; i += 2) {
    lng += kette[i];
    lat += kette[i + 1];
    punkte.push([lat / 1000, lng / 1000]);
  }
  return punkte;
}

/** Die Ebenen von unten nach oben; feine Umrisse kommen später dazu und lägen sonst über den Flüssen. */
const EBENEN = ["land", "grenzen", "heimat", "wasser"] as const;
type Ebene = (typeof EBENEN)[number];

const stil = (ebene: Ebene, className: string) => ({ pane: `grund-${ebene}`, interactive: false, className });

const flaeche = (land: Kette[][], ebene: Ebene, className: string) =>
  L.polygon(land.map((ringe) => ringe.map(entpacke)), stil(ebene, className));

const linien = (ketten: Kette[], ebene: Ebene, className: string) => L.polyline(ketten.map(entpacke), stil(ebene, className));

function zeichneStaat(s: Staat): L.LayerGroup {
  return L.layerGroup([
    flaeche(s.land, "land", "land"),
    ...(s.regionen ? [linien(s.regionen, "grenzen", "regionsgrenze")] : []),
    linien(s.grenzen, "grenzen", "staatsgrenze"),
  ]);
}

function zeichneGewaesser(g: Gewaesser): L.LayerGroup {
  return L.layerGroup([...g.fluesse.map((f) => linien(f.linien, "wasser", "fluss")), flaeche(g.seen, "wasser", "see")]);
}

function zeichneDeutschland(d: Deutschland): L.LayerGroup {
  const geo = (type: string, coordinates: unknown, className: string) =>
    L.geoJSON({ type, coordinates } as never, { ...stil("heimat", className), style: { className } });
  return L.layerGroup([
    geo("MultiPolygon", d.deutschland, "land heimat"),
    geo("MultiPolygon", d.hessen, "land hessen"),
    ...(d.kreise ? [geo("MultiLineString", d.kreise, "kreisgrenze")] : []),
    geo("MultiLineString", d.laender, "landesgrenze"),
  ]);
}

/**
 * Legt Land, Grenzen, Flüsse und Ortsnamen unter die Markierungen.
 *
 * Je näher man kommt, desto mehr steht auf der Karte; die feineren Umrisse
 * werden erst geladen, wenn man sie braucht.
 *
 * @param belegt Orte mit eigener Markierung; ihr Name steht dort schon.
 * @param markierungen Liefert, welche Flächen die Markierungen samt ihren Namen gerade bedecken.
 * @returns Zeichnet die Beschriftung neu, etwa nachdem sich Markierungen verschoben haben.
 */
export function legeGrund(map: L.Map, belegt: Set<string>, markierungen: () => Flaeche[]): () => void {
  EBENEN.forEach((e, i) => {
    map.createPane(`grund-${e}`).style.zIndex = String(300 + i * 10);
  });
  flaeche([...grobe.fern, ...grobe.saum], "land", "land").addTo(map);

  const grobeStaaten = new Map(Object.entries(grobe.europa).map(([kuerzel, s]) => [kuerzel, zeichneStaat(s).addTo(map)]));
  const feineStaaten = new Map<string, L.LayerGroup>();
  const grobesDeutschland = zeichneDeutschland(grobe).addTo(map);
  const grobesWasser = zeichneGewaesser(grobe).addTo(map);
  let deutschland: Deutschland | null = null;
  let feinesDeutschland: L.LayerGroup | null = null;
  let europa: FeinesEuropa | null = null;
  let feinesWasser: L.LayerGroup | null = null;
  const angefragt = new Set<string>();
  const beschriftung = L.layerGroup().addTo(map);

  /** Lädt einmal nach. Scheitert es, bleibt die Karte benutzbar, nur gröber. */
  const lade = (was: string, holen: () => Promise<{ default: unknown }>, fertig: (inhalt: unknown) => void) => {
    if (angefragt.has(was)) return;
    angefragt.add(was);
    holen().then(
      (m) => {
        // Die Seite kann inzwischen verlassen sein.
        if (!map.getPane("grund-land")?.isConnected) return;
        fertig(m.default);
        wechsle();
      },
      () => undefined,
    );
  };

  const zeige = (ebene: L.LayerGroup | null | undefined, an: boolean) => {
    if (ebene && map.hasLayer(ebene) !== an) map[an ? "addLayer" : "removeLayer"](ebene);
  };

  const beschrifte = () => {
    beschriftung.clearLayers();
    const zoom = map.getZoom();
    const sicht = map.getBounds().pad(0.1);
    const nahEuropa = zoom >= EUROPA_FEIN_AB ? europa : null;
    const nahDeutschland = zoom >= DEUTSCHLAND_FEIN_AB ? deutschland : null;
    const besetzt = markierungen();
    const setze = (lat: number, lng: number, flaeche: (p: L.Point) => Flaeche, klasse: string, html: string) => {
      const f = flaeche(map.latLngToLayerPoint([lat, lng]));
      if (besetzt.some((b) => stoesstAn(b, f))) return;
      besetzt.push(f);
      L.marker([lat, lng], { interactive: false, keyboard: false, icon: L.divIcon({ className: klasse, html, iconSize: [0, 0] }) }).addTo(beschriftung);
    };
    const inSicht = ([, lat, lng, ab]: Ort) => zoom >= ab && sicht.contains([lat, lng]);
    const setzeOrt = ([name, lat, lng]: Ort) => {
      const breite = name.length * 7.2 + 12;
      setze(lat, lng, (p) => [p.x - 5, p.y - 11, p.x + breite, p.y + 11], "stadt", `<span>${name}</span>`);
    };

    // Nah dran weiß man, in welchem Land man ist; dort zählen die Orte.
    if (zoom < EUROPA_FEIN_AB) {
      for (const [name, lat, lng] of grobe.laendernamen.filter(inSicht)) {
        const halb = name.length * 4.5 + 4;
        setze(lat, lng, (p) => [p.x - halb, p.y - 10, p.x + halb, p.y + 10], "landname", `<span>${name}</span>`);
      }
    }

    // Die großen Städte zuerst, dann die Flüsse: Kleinere Orte weichen beiden.
    const orte = [...(nahDeutschland ?? grobe).orte, ...(nahEuropa?.orte ?? grobe.orteEuropa)]
      .filter((o) => inSicht(o) && !belegt.has(o[0]))
      .sort((a, b) => a[3] - b[3]);
    orte.filter((o) => o[3] < 7).forEach(setzeOrt);
    for (const f of (nahEuropa ?? grobe).fluesse) {
      // Ein Name je Fluss genügt, sonst steht er auf einem Bild dreimal.
      const schild = [...f.schilder].reverse().find(([lat, lng, , ab]) => zoom >= ab && sicht.contains([lat, lng]));
      if (!schild) continue;
      const [lat, lng, grad, , inDeutschland] = schild;
      const halb = f.name.length * 4 + 4;
      const quer = Math.abs(Math.cos((grad * Math.PI) / 180)) * halb + 8;
      const hoch = Math.abs(Math.sin((grad * Math.PI) / 180)) * halb + 8;
      setze(lat, lng, (p) => [p.x - quer, p.y - hoch, p.x + quer, p.y + hoch], `flussname${inDeutschland ? " daheim" : ""}`, `<span style="--grad:${grad}deg">${f.name}</span>`);
    }
    orte.filter((o) => o[3] >= 7).forEach(setzeOrt);
  };

  const wechsle = () => {
    const zoom = map.getZoom();
    map.getContainer().classList.toggle("ganz-europa", zoom < 5);
    const sicht = map.getBounds().pad(0.2);

    const nah = zoom >= EUROPA_FEIN_AB;
    if (nah) {
      lade("europa", () => import("@/neu/components/karte/europaFein.json"), (inhalt) => {
        europa = inhalt as FeinesEuropa;
        feinesWasser = zeichneGewaesser(europa);
      });
    }
    zeige(feinesWasser, nah);
    zeige(grobesWasser, !nah || !feinesWasser);
    for (const [kuerzel, { rahmen: [sued, west, nord, ost] }] of Object.entries(grobe.europa)) {
      const gebraucht = nah && sicht.intersects([[sued, west], [nord, ost]]);
      if (gebraucht) lade(kuerzel, STAATEN[`./laender/${kuerzel}.json`], (inhalt) => feineStaaten.set(kuerzel, zeichneStaat(inhalt as Staat)));
      const fein = feineStaaten.get(kuerzel);
      zeige(fein, gebraucht);
      zeige(grobeStaaten.get(kuerzel), !gebraucht || !fein);
    }

    const ganzNah = zoom >= DEUTSCHLAND_FEIN_AB;
    if (ganzNah) {
      lade("deutschland", () => import("@/neu/components/karte/umrisseFein.json"), (inhalt) => {
        deutschland = inhalt as Deutschland;
        feinesDeutschland = zeichneDeutschland(deutschland);
      });
    }
    zeige(feinesDeutschland, ganzNah);
    zeige(grobesDeutschland, !ganzNah || !feinesDeutschland);
    beschrifte();
  };
  map.on("moveend", wechsle);
  return wechsle;
}
