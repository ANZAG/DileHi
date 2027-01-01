import type { ExpressionSpecification, FilterSpecification, LayerSpecification, StyleSpecification } from "maplibre-gl";
import { umrisse } from "@/neu/components/karte/umrisse";

/**
 * Die Vektorkacheln der OpenStreetMap Foundation, Aufbau „Shortbread 1“.
 *
 * Regeln: https://operations.osmfoundation.org/policies/vector/ – Herkunft
 * nennen, nicht auf Vorrat laden. Eine Zusage, dass der Dienst immer da ist,
 * gibt es nicht; fehlt er, zeichnen die eigenen Umrisse die Karte allein.
 */
const KACHELN = "https://vector.openstreetmap.org/shortbread_v1/{z}/{x}/{y}.mvt";

/**
 * Ab dieser Vergrößerung kommt die Karte von OpenStreetMap. Darunter reichen
 * die eigenen Umrisse: Sie sind sofort da, während dort eine einzige Kachel
 * mit Ortsnamen in allen Sprachen der Welt so viel wiegt wie ganz Europa hier.
 */
export const KACHELN_AB = 6;

/**
 * Ab hier kommen die Kacheln mit allen Einzelheiten. Dazwischen bleiben die der
 * Stufe 6 stehen: Auf Stufe 7 und 8 wiegt eine Kachel bis zu 750 KB, weil
 * jedes Waldstück darin steht, und am Handy lüde ein Blick mehrere Megabyte.
 */
const GENAU_AB = 9;

/** So lange bleibt der grobe Stand noch stehen, damit beim Nachladen keine Lücke aufgeht. */
const GROB_BIS = 9.6;

/** Namen der beiden Kartenquellen mit Kacheln, wie ihn die Ereignisse der Karte nennen. */
const WEIT = "osm-weit";
const NAH = "osm-nah";
export const OSM = [WEIT, NAH];

/** Name der Kartenquelle mit den Plätzen der Markierungen. */
export const MARKEN = "marken";

/** Diese Ebene deckt die eigenen Umrisse zu, sobald die genauen da sind. */
export const DECKE = "osm-land";

/** Die Städte aus den eigenen Daten; fehlen die Kacheln, bleiben sie auch nah dran stehen. */
export const EIGENE_NAMEN = ["stadt", "landname"];

const SCHRIFT = ["Instrument Sans", "sans-serif"];

/** Der deutsche Name, wo es einen gibt: Prag statt Praha. */
const NAME: ExpressionSpecification = ["coalesce", ["get", "name_de"], ["get", "name"]];

/** Werte, die mit der Vergrößerung stufenlos wachsen: abwechselnd Stufe und Wert. */
const mitZoom = (...stufen: number[]) => ["interpolate", ["exponential", 1.4], ["zoom"], ...stufen] as unknown as ExpressionSpecification;

const ist = (feld: string, ...werte: (string | number)[]): FilterSpecification => ["in", ["get", feld], ["literal", werte]];

/**
 * Baut die Karte in den Farben, die gerade im Stylesheet gelten.
 *
 * @param farbe Liefert den Wert einer Farbe, z. B. für "--wasser".
 * @param belegt Orte mit eigener Markierung; ihr Name steht dort schon.
 */
export function kartenstil(farbe: (name: string) => string, belegt: string[]): StyleSpecification {
  const f = {
    wasser: farbe("--wasser"), land: farbe("--land"), heimat: farbe("--heimat"), hessen: farbe("--hessen"),
    staat: farbe("--staat"), region: farbe("--region"), bundesland: farbe("--land-grenze"), fluss: farbe("--fluss"),
    wald: farbe("--wald"), siedlung: farbe("--siedlung"), haus: farbe("--haus"), strasse: farbe("--strasse"), bahn: farbe("--bahn"),
    stadt: farbe("--stadt"), landname: farbe("--landname"), flussname: farbe("--flussname"), tinte: farbe("--tinte"),
  };
  const rund = { "line-join": "round", "line-cap": "round" } as const;
  const hof = { "text-halo-color": f.land, "text-halo-width": 1.6 };

  const eigen = (id: string, art: string, rest: object): LayerSpecification =>
    ({ id, source: "umrisse", filter: ["==", ["get", "art"], art], ...rest }) as unknown as LayerSpecification;
  const weit = (id: string, ebene: string, rest: object): LayerSpecification =>
    ({ id: `${id}-weit`, source: WEIT, "source-layer": ebene, minzoom: KACHELN_AB, maxzoom: GROB_BIS, ...rest }) as unknown as LayerSpecification;
  const nah = (id: string, ebene: string, rest: object): LayerSpecification =>
    ({ id: `${id}-nah`, source: NAH, "source-layer": ebene, minzoom: GENAU_AB, ...rest }) as unknown as LayerSpecification;
  /** Dieselbe Ebene aus beiden Quellen. */
  const beide = (id: string, ebene: string, rest: object) => [weit(id, ebene, rest), nah(id, ebene, rest)];

  const strasse = (arten: string[], breite: ExpressionSpecification) => ({
    type: "line", layout: rund,
    filter: ["all", ist("kind", ...arten), ["!=", ["get", "tunnel"], true], ["!=", ["get", "rail"], true]],
    paint: { "line-color": f.strasse, "line-width": breite },
  });
  const ort = (arten: string[], groesse: ExpressionSpecification) => ({
    type: "symbol",
    filter: ["all", ist("kind", ...arten), ["!", ist("name", ...belegt)]],
    layout: { "text-field": NAME, "text-font": SCHRIFT, "text-size": groesse, "text-max-width": 8, "text-padding": 6, "symbol-sort-key": ["-", 0, ["get", "population"]] },
    paint: { "text-color": f.stadt, ...hof },
  });
  const grenze = (stufe: number) => ["all", ["==", ["get", "admin_level"], stufe], ["!=", ["get", "maritime"], true]];
  const nurUnten = { maxzoom: KACHELN_AB };
  const bisGenau = { maxzoom: GROB_BIS };
  const abStufe: FilterSpecification = [">=", ["zoom"], ["get", "ab"]];

  return {
    version: 8,
    sources: {
      umrisse: { type: "geojson", data: umrisse(), tolerance: 0.2 },
      [WEIT]: { type: "vector", tiles: [KACHELN], minzoom: KACHELN_AB, maxzoom: KACHELN_AB },
      [NAH]: { type: "vector", tiles: [KACHELN], minzoom: GENAU_AB, maxzoom: 14 },
      [MARKEN]: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
    },
    layers: [
      { id: "meer", type: "background", paint: { "background-color": f.wasser } },
      eigen("land", "land", { type: "fill", paint: { "fill-color": f.land } }),
      { id: DECKE, type: "background", minzoom: KACHELN_AB, paint: { "background-color": f.land, "background-opacity": 0, "background-opacity-transition": { duration: 250 } } },

      // Deutschland und Hessen sind hinterlegt, damit man sich sofort zurechtfindet; nah dran wäre der Ton nur noch ein Schleier.
      eigen("heimat", "heimat", { type: "fill", maxzoom: 10, paint: { "fill-color": f.heimat, "fill-opacity": ["interpolate", ["linear"], ["zoom"], 8, 1, 10, 0] } }),
      eigen("hessen", "hessen", { type: "fill", maxzoom: 10, paint: { "fill-color": f.hessen, "fill-opacity": ["interpolate", ["linear"], ["zoom"], 8, 1, 10, 0] } }),

      nah("wald", "land", { type: "fill", filter: ist("kind", "forest"), paint: { "fill-color": f.wald, "fill-opacity": ["interpolate", ["linear"], ["zoom"], 9, 0.4, 10, 1] } }),
      nah("siedlung", "land", { type: "fill", minzoom: 10, filter: ist("kind", "residential", "industrial", "commercial", "retail"), paint: { "fill-color": f.siedlung } }),

      // Unter dem Wasser: Wo ein Fluss die Grenze ist, genügt der Fluss.
      eigen("bundesland", "bundesland", { type: "line", ...bisGenau, layout: rund, paint: { "line-color": f.bundesland, "line-width": 1 } }),
      nah("bundesland", "boundaries", { type: "line", minzoom: GROB_BIS, filter: grenze(4), layout: rund, paint: { "line-color": f.bundesland, "line-width": 1.2 } }),

      ...beide("meer", "ocean", { type: "fill", paint: { "fill-color": f.wasser } }),
      eigen("see", "see", { type: "fill", ...nurUnten, paint: { "fill-color": f.fluss } }),
      // Weiher wären von weitem nur Sprenkel.
      ...beide("see", "water_polygons", { type: "fill", filter: ["any", ist("kind", "river"), [">=", ["get", "way_area"], ["step", ["zoom"], 4e6, 9, 2e5, 11, 0]]], paint: { "fill-color": f.fluss } }),
      // Schmalere Flüsse liefern die Kacheln erst ab Stufe 9.
      eigen("fluss", "fluss", { type: "line", maxzoom: GENAU_AB, layout: rund, paint: { "line-color": f.fluss, "line-width": mitZoom(2, 0.6, 5, 1.6, 9, 2.4) } }),
      nah("fluss", "water_lines", { type: "line", filter: ["!=", ["get", "tunnel"], true], layout: rund, paint: { "line-color": f.fluss, "line-width": mitZoom(9, 1.4, 14, 5) } }),
      nah("haus", "buildings", { type: "fill", minzoom: 14, paint: { "fill-color": f.haus } }),

      nah("bahn", "streets", { type: "line", minzoom: 10, filter: ["all", ist("kind", "rail"), ["!=", ["get", "tunnel"], true]], paint: { "line-color": f.bahn, "line-width": mitZoom(10, 0.6, 15, 1.6) } }),
      nah("weg", "streets", { ...strasse(["unclassified", "residential", "living_street", "pedestrian", "service", "track"], mitZoom(12, 0.6, 16, 7)), minzoom: 12 }),
      nah("nebenstrasse", "streets", { ...strasse(["secondary", "tertiary"], mitZoom(9, 0.5, 12, 1.8, 16, 11)), minzoom: 9.5 }),
      nah("bundesstrasse", "streets", strasse(["primary", "trunk"], mitZoom(8, 0.6, 12, 2.6, 16, 14))),
      ...beide("autobahn", "streets", strasse(["motorway"], mitZoom(6, 0.6, 9, 1.8, 12, 4, 16, 18))),

      eigen("region", "region", { type: "line", minzoom: 3.5, ...nurUnten, layout: rund, paint: { "line-color": f.region, "line-width": 1 } }),
      eigen("staat", "staat", { type: "line", ...nurUnten, layout: rund, paint: { "line-color": f.staat, "line-width": mitZoom(2, 0.7, 6, 1.6) } }),
      ...beide("staat", "boundaries", { type: "line", filter: grenze(2), layout: rund, paint: { "line-color": f.staat, "line-width": mitZoom(6, 1.6, 12, 3) } }),

      // Von hier an stehen die wichtigsten Namen zuletzt: Obere Ebenen bekommen ihren Platz zuerst.
      nah("strassenname", "street_labels", { type: "symbol", minzoom: 13, layout: { "symbol-placement": "line", "text-field": NAME, "text-font": SCHRIFT, "text-size": 12 }, paint: { "text-color": f.stadt, ...hof } }),
      nah("dorf", "place_labels", { ...ort(["village", "hamlet", "suburb"], mitZoom(10, 12, 14, 15)), minzoom: 10 }),
      eigen("flussname", "flussname", {
        type: "symbol", maxzoom: 12, filter: ["all", ["==", ["get", "art"], "flussname"], abStufe],
        layout: { "text-field": ["get", "name"], "text-font": SCHRIFT, "text-size": 13, "text-rotate": ["get", "grad"], "text-letter-spacing": 0.04 },
        paint: { "text-color": f.flussname, ...hof },
      }),
      nah("flussname", "water_lines_labels", { type: "symbol", minzoom: 12, layout: { "symbol-placement": "line", "text-field": NAME, "text-font": SCHRIFT, "text-size": 13 }, paint: { "text-color": f.flussname, ...hof } }),
      nah("kleinstadt", "place_labels", ort(["town"], mitZoom(7, 12, 12, 16))),
      nah("grossstadt", "place_labels", ort(["city", "capital", "state_capital"], mitZoom(6, 13, 12, 20))),
      eigen("stadt", "stadt", {
        type: "symbol", ...bisGenau, filter: ["all", ["==", ["get", "art"], "stadt"], abStufe, ["!", ist("name", ...belegt)]],
        layout: { "text-field": ["get", "name"], "text-font": SCHRIFT, "text-size": 13, "text-padding": 6, "symbol-sort-key": ["get", "ab"] },
        paint: { "text-color": f.stadt, ...hof },
      }),
      eigen("landname", "landname", {
        type: "symbol", ...nurUnten, filter: ["all", ["==", ["get", "art"], "landname"], abStufe],
        layout: { "text-field": ["get", "name"], "text-font": SCHRIFT, "text-size": 14, "text-letter-spacing": 0.06 },
        paint: { "text-color": f.landname, ...hof },
      }),
      // Hält Ortsnamen von den Markierungen fern und nennt nah dran die Wohnorte.
      {
        id: "platz", type: "symbol", source: MARKEN,
        layout: {
          "icon-image": "platz", "icon-offset": ["get", "versatz"], "icon-allow-overlap": true,
          "text-field": ["step", ["zoom"], "", 8, ["get", "name"]], "text-font": ["Instrument Sans SemiBold", ...SCHRIFT], "text-size": 14,
          // Liegen zwei Wohnorte dicht beieinander, rutscht ein Name über oder neben seine Markierung.
          "text-variable-anchor": ["top", "bottom", "left", "right"], "text-radial-offset": 1.45, "text-justify": "auto", "text-optional": true,
        },
        paint: { "text-color": f.tinte, ...hof },
      },
    ],
  };
}
