import type { Feature, FeatureCollection, Geometry } from "geojson";
import roh from "@/neu/components/karte/umrisse.json";

/*
 * Herkunft der Umrisse, die auf dem eigenen Server liegen:
 *
 * Deutsche Länder: © GeoBasis-DE / BKG 2021, dl-de/by-2-0, vereinfacht.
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

/** Name, Breite, Länge, ab welcher Stufe (gezählt in Kacheln von 256 Bildpunkten); die wichtigsten zuerst. */
type Ort = [string, number, number, number];

interface Umrisse {
  deutschland: number[][][][];
  hessen: number[][][][];
  laender: number[][][];
  orte: Ort[];
  seen: Kette[][];
  /** Die Schilder nennen Breite, Länge, Neigung in Grad und ab welcher Stufe der Name dort stehen kann. */
  fluesse: { name: string; linien: Kette[]; schilder: number[][] }[];
  /** Afrika und der Osten, damit Europa nicht im Meer schwimmt. */
  fern: Kette[][];
  /** Streifen unter der deutschen Grenze: Die Nachbarn kommen aus einer anderen Quelle, sonst klafft dort eine Lücke. */
  saum: Kette[][];
  /** Je Länderkürzel; jede gemeinsame Grenze steht nur bei einem der beiden Nachbarn. */
  europa: Record<string, { land: Kette[][]; grenzen: Kette[]; regionen?: Kette[] }>;
  laendernamen: Ort[];
  orteEuropa: Ort[];
}

function entpacke(kette: Kette): number[][] {
  const punkte: number[][] = [];
  let lng = 0;
  let lat = 0;
  for (let i = 0; i < kette.length; i += 2) {
    lng += kette[i];
    lat += kette[i + 1];
    punkte.push([lng / 1000, lat / 1000]);
  }
  return punkte;
}

/**
 * Die eigenen Umrisse als GeoJSON. Die Eigenschaft `art` sagt, was eine Form
 * ist: land, see, heimat, hessen, staat, region, bundesland, fluss,
 * flussname, landname oder stadt.
 */
export function umrisse(): FeatureCollection {
  const u = roh as unknown as Umrisse;
  const form = (art: string, geometry: Geometry, mehr: object = {}): Feature => ({ type: "Feature", geometry, properties: { art, ...mehr } });
  const flaeche = (art: string, teile: Kette[][]) => form(art, { type: "MultiPolygon", coordinates: teile.map((ringe) => ringe.map(entpacke)) });
  const linien = (art: string, ketten: Kette[]) => form(art, { type: "MultiLineString", coordinates: ketten.map(entpacke) });
  // Die Karte zählt ihre Stufen in Kacheln von 512 Bildpunkten, also eine weniger.
  const punkt = (art: string, [name, lat, lng, ab]: Ort, mehr: object = {}) =>
    form(art, { type: "Point", coordinates: [lng, lat] }, { name, ab: ab - 1, ...mehr });
  const staaten = Object.values(u.europa);

  return {
    type: "FeatureCollection",
    features: [
      flaeche("land", [...u.fern, ...u.saum, ...staaten.flatMap((s) => s.land)]),
      flaeche("see", u.seen),
      form("heimat", { type: "MultiPolygon", coordinates: u.deutschland }),
      form("hessen", { type: "MultiPolygon", coordinates: u.hessen }),
      linien("staat", staaten.flatMap((s) => s.grenzen)),
      linien("region", staaten.flatMap((s) => s.regionen ?? [])),
      form("bundesland", { type: "MultiLineString", coordinates: u.laender }),
      linien("fluss", u.fluesse.flatMap((f) => f.linien)),
      ...u.fluesse.flatMap((f) => f.schilder.map(([lat, lng, grad, ab]) => punkt("flussname", [f.name, lat, lng, ab], { grad }))),
      ...u.laendernamen.map((o) => punkt("landname", o)),
      ...[...u.orte, ...u.orteEuropa].map((o) => punkt("stadt", o)),
    ],
  };
}
