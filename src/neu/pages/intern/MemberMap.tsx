import { useEffect, useMemo, useRef, useState } from "react";
import { EINBLENDEN_SEITE } from "@/lib/einblenden";
import { CalendarDays, ChevronDown, MapPin, Minus, Moon, Plus, Sun, X } from "lucide-react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ladeTermineFuerKarte,
  merkeOrtskoordinaten,
  veranstaltungSchluessel,
  type KartenTermin,
} from "@/daten/veranstaltungen";
import {
  ladeKartenEinwilligung,
  ladeKartenMitglieder,
  merkeWohnortKoordinaten,
  mitgliedSchluessel,
  type KartenMitglied,
} from "@/daten/mitglieder";
import { useAuth } from "@/hooks/useAuth";
import { useMerker } from "@/hooks/useMerker";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "leaflet.markercluster";
import "leaflet.markercluster/dist/MarkerCluster.css";
import { datumDe, zeitpunktDe } from "@/lib/datum";
import { SEITE } from "@/lib/layout";
import { Seitenkopf } from "@/neu/components/intern/Seitenkopf";
import { geocodeAdresse, geocodeOrt, type Koordinaten } from "@/lib/geocode";
import umrisse from "@/neu/components/karte/umrisse.json";

// Feste Leerwerte: Ein neues [] oder {} bei jedem Rendern liesse die Karte
// jedes Mal neu aufbauen.
const KEINE_MITGLIEDER: KartenMitglied[] = [];
const KEINE_TERMINE: KartenTermin[] = [];
const NICHTS_NACHGESCHLAGEN: Record<string, Koordinaten> = {};

// Die Umrisse stammen aus Natural Earth (gemeinfrei) und liegen auf dem eigenen Server:
// Ein fremder Kartendienst bekäme sonst bei jedem Aufruf die IP-Adresse des Mitglieds.

/** Städte zur Orientierung: Name, Breite, Länge und ab welcher Vergrößerung sie erscheinen. */
const STAEDTE: [string, number, number, number][] = [
  ["Berlin", 52.52, 13.405, 5], ["Hamburg", 53.551, 9.994, 5], ["München", 48.137, 11.575, 5], ["Köln", 50.938, 6.96, 5],
  ["Frankfurt", 50.111, 8.682, 7], ["Stuttgart", 48.776, 9.183, 6], ["Hannover", 52.374, 9.738, 6], ["Leipzig", 51.34, 12.375, 6],
  ["Nürnberg", 49.454, 11.077, 7], ["Kassel", 51.313, 9.497, 7], ["Trier", 49.756, 6.641, 7], ["Mannheim", 49.489, 8.467, 8],
  ["Mainz", 49.993, 8.247, 9], ["Wiesbaden", 50.083, 8.24, 8], ["Koblenz", 50.357, 7.589, 8], ["Limburg", 50.387, 8.067, 9],
  ["Gießen", 50.584, 8.678, 8], ["Darmstadt", 49.872, 8.651, 9], ["Siegen", 50.875, 8.024, 9], ["Bingen", 49.967, 7.895, 10],
  ["Idstein", 50.218, 8.267, 10], ["Rüsselsheim", 49.989, 8.422, 10], ["Hanau", 50.133, 8.917, 10], ["Weilburg", 50.485, 8.262, 10],
];

const KALENDER = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="3"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>';

interface Ort {
  schluessel: string;
  lat: number;
  lng: number;
  name: string;
  mitglieder: string[];
  termine: { id: string; title: string; start_date: string; all_day: boolean | null; location: string }[];
}

type OrtMarkierung = L.Marker & { ort?: Ort };

/** Eine runde Markierung mit Zahl oder Kalender; ab 44 px bleibt sie am Handy treffbar. */
function markierung(art: "mitglied" | "termin", zahl: number, gewaehlt = false): L.DivIcon {
  return L.divIcon({
    className: `ortsmarke marke-${art}${gewaehlt ? " gewaehlt" : ""}`,
    html: `<i>${art === "termin" ? KALENDER + (zahl > 1 ? `<b>${zahl}</b>` : "") : zahl}</i>`,
    iconSize: [44, 44],
    // Termine sitzen über der Zahl, damit am selben Ort beides sichtbar bleibt.
    iconAnchor: [22, art === "termin" ? 50 : 22],
  });
}

function terminZeit(t: { start_date: string; all_day: boolean | null }): string {
  return t.all_day ? datumDe(t.start_date) : zeitpunktDe(t.start_date);
}

const MemberMap = () => {
  const { user } = useAuth();
  const mapRef = useRef<L.Map | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Die Datenbankfunktion gibt nur die für die Karte nötigen Spalten heraus.
  const { data: gespeichert = KEINE_MITGLIEDER, isLoading } = useQuery({
    queryKey: mitgliedSchluessel.karte(),
    queryFn: ladeKartenMitglieder,
  });

  // Mitglieder, die auf die Karte wollen, aber keine gespeicherten Koordinaten haben.
  const ohneKoordinaten = useMemo(
    () => gespeichert.filter((p) => (p.map_lat == null || p.map_lng == null) && (p.city || p.zip)),
    [gespeichert],
  );

  // Eigene Abfrage, damit die Karte nicht wartet: Nominatim erlaubt eine Anfrage
  // je Sekunde. Das Ergebnis bleibt in dieser Sitzung, denn fremde Profile darf
  // niemand zurückschreiben – die Datenbank ignoriert das ohne Fehlermeldung.
  const { data: nachgeschlagen = NICHTS_NACHGESCHLAGEN } = useQuery({
    queryKey: mitgliedSchluessel.karteNachgeschlagen(ohneKoordinaten.map((p) => `${p.id}|${p.zip ?? ""}|${p.city ?? ""}`)),
    enabled: ohneKoordinaten.length > 0,
    staleTime: Infinity,
    gcTime: Infinity,
    // Scheitert eine Anfrage (kein Netz, 429), bricht der Durchlauf ab; was bis
    // dahin gefunden wurde, hat sich geocode gemerkt.
    retry: 1,
    queryFn: async ({ signal }) => {
      const gefunden: Record<string, Koordinaten> = {};
      for (const p of ohneKoordinaten) {
        const punkt = await geocodeOrt(p.zip, p.city, signal);
        if (!punkt) continue;
        gefunden[p.id] = punkt;
        // Das eigene Profil darf man ändern – dort die Lücke gleich schliessen.
        if (p.id === user?.id) {
          await merkeWohnortKoordinaten(p.id, punkt.lat, punkt.lng).catch((error: { message: string }) =>
            console.warn("Koordinaten konnten nicht im Profil gespeichert werden:", error.message),
          );
        }
      }
      return gefunden;
    },
  });

  const members = useMemo(
    () =>
      gespeichert.flatMap((p) => {
        const punkt = p.map_lat != null && p.map_lng != null ? { lat: p.map_lat, lng: p.map_lng } : nachgeschlagen[p.id];
        return punkt
          ? [{ id: p.id, display_name: p.display_name, city: p.city || "–", map_lat: punkt.lat, map_lng: punkt.lng }]
          : [];
      }),
    [gespeichert, nachgeschlagen],
  );

  const { data: termine = KEINE_TERMINE } = useQuery({
    queryKey: veranstaltungSchluessel.fuerKarte(),
    // Ab heute früh: Ein Termin verschwindet erst am Tag nach seinem Ende.
    queryFn: () => ladeTermineFuerKarte(),
  });

  const termineOhneKoordinaten = useMemo(
    () => termine.filter((e) => (e.location_lat == null || e.location_lng == null) && e.location),
    [termine],
  );

  // Eigene Abfrage, damit Veranstaltungen mit gespeicherten Koordinaten sofort erscheinen.
  const { data: orte = NICHTS_NACHGESCHLAGEN } = useQuery({
    queryKey: mitgliedSchluessel.karteOrte([...new Set(termineOhneKoordinaten.map((e) => e.location!))]),
    enabled: termineOhneKoordinaten.length > 0,
    staleTime: Infinity,
    gcTime: Infinity,
    retry: 1,
    queryFn: async ({ signal }) => {
      const gefunden: Record<string, Koordinaten> = {};
      for (const e of termineOhneKoordinaten) {
        const ort = e.location!;
        const punkt = await geocodeAdresse(ort, signal);
        if (!punkt) continue;
        gefunden[ort] = punkt;
        // Zurückschreiben gelingt nur, wer die Veranstaltung ändern darf; bei
        // allen anderen ändert die Datenbank still nichts.
        await merkeOrtskoordinaten(e.id, punkt.lat, punkt.lng).catch((error: { message: string }) =>
          console.warn("Koordinaten der Veranstaltung konnten nicht gespeichert werden:", error.message),
        );
      }
      return gefunden;
    },
  });

  const events = useMemo(
    () =>
      termine.flatMap((e) => {
        const punkt =
          e.location_lat != null && e.location_lng != null
            ? { lat: e.location_lat, lng: e.location_lng }
            : e.location
              ? orte[e.location]
              : undefined;
        return punkt && e.location
          ? [{ id: e.id, title: e.title, location: e.location, start_date: e.start_date, end_date: e.end_date, all_day: e.all_day, lat: punkt.lat, lng: punkt.lng }]
          : [];
      }),
    [termine, orte],
  );

  const { data: userOptedIn } = useQuery({
    queryKey: mitgliedSchluessel.karteEinwilligung(user?.id),
    enabled: !!user,
    queryFn: () => ladeKartenEinwilligung(user!.id),
  });

  const hasData = members.length > 0 || events.length > 0;

  // Wer am selben Ort wohnt, steht in einer Markierung; einzelne Punkte lägen übereinander.
  const orteAufKarte = useMemo(() => {
    const je = new Map<string, Ort>();
    const ort = (art: string, lat: number, lng: number, name: string) => {
      const schluessel = `${art}|${name}`;
      if (!je.has(schluessel)) je.set(schluessel, { schluessel, lat, lng, name, mitglieder: [], termine: [] });
      return je.get(schluessel)!;
    };
    for (const m of members) ort("m", m.map_lat, m.map_lng, m.city === "–" ? "Ohne Ortsangabe" : m.city).mitglieder.push(m.display_name ?? "Mitglied");
    for (const e of events) ort("t", e.lat, e.lng, e.location).termine.push(e);
    return [...je.values()];
  }, [members, events]);

  const [gewaehlt, setGewaehlt] = useState<Ort | null>(null);
  const [hell, setHell] = useMerker("karte-hell");
  const dunkel = hell !== "1";
  const markenRef = useRef(new Map<string, OrtMarkierung>());

  useEffect(() => {
    if (!containerRef.current || !hasData || isLoading) return;

    const map = L.map(containerRef.current, {
      zoomControl: false,
      attributionControl: false,
      minZoom: 5,
      maxZoom: 10.5,
      zoomSnap: 0.5,
      // Sonst bliebe man beim Scrollen durch die Seite in der Karte hängen.
      scrollWheelZoom: false,
      maxBounds: [[44, -2], [57.5, 21]],
    });
    mapRef.current = map;

    const flaeche = (koordinaten: number[][][][], className: string) =>
      L.geoJSON({ type: "MultiPolygon", coordinates: koordinaten } as never, { interactive: false, style: { className } }).addTo(map);
    flaeche(umrisse.nachbarn as number[][][][], "land");
    flaeche(umrisse.deutschland as number[][][][], "land heimat");
    L.geoJSON({ type: "MultiLineString", coordinates: umrisse.fluesse } as never, { interactive: false, style: { className: "fluss" } }).addTo(map);

    const beschriftung = L.layerGroup().addTo(map);
    const belegt = new Set(orteAufKarte.map((o) => o.name));
    const beschrifte = () => {
      beschriftung.clearLayers();
      for (const [name, lat, lng, ab] of STAEDTE) {
        if (map.getZoom() < ab || belegt.has(name)) continue;
        // Unter einer Markierung wäre der Name nur halb zu lesen.
        const punkt = map.latLngToLayerPoint([lat, lng]);
        const verdeckt = orteAufKarte.some((o) => {
          const p = map.latLngToLayerPoint([o.lat, o.lng]);
          return Math.abs(p.x - punkt.x) < 64 && Math.abs(p.y - punkt.y) < 46;
        });
        if (verdeckt) continue;
        L.marker([lat, lng], { interactive: false, keyboard: false, icon: L.divIcon({ className: "stadt", html: `<span>${name}</span>`, iconSize: [0, 0] }) }).addTo(beschriftung);
      }
      // Die eigenen Orte tragen ihren Namen erst, wenn genug Platz zwischen den Markierungen ist.
      containerRef.current?.classList.toggle("nah", map.getZoom() >= 9);
    };
    map.on("zoomend", beschrifte);

    const summe = (cluster: L.MarkerCluster, feld: "mitglieder" | "termine") =>
      cluster.getAllChildMarkers().reduce((s, m) => s + ((m as OrtMarkierung).ort?.[feld].length ?? 0), 0);
    const gruppe = (art: "mitglied" | "termin") =>
      L.markerClusterGroup({
        maxClusterRadius: 44,
        showCoverageOnHover: false,
        spiderfyOnMaxZoom: true,
        iconCreateFunction: (c) => markierung(art, summe(c, art === "mitglied" ? "mitglieder" : "termine")),
      });
    const mitgliederGruppe = gruppe("mitglied");
    const terminGruppe = gruppe("termin");

    const marken = markenRef.current;
    marken.clear();
    for (const o of orteAufKarte) {
      const art = o.termine.length > 0 ? "termin" : "mitglied";
      const zahl = o.termine.length || o.mitglieder.length;
      const name = art === "termin" ? o.termine.map((t) => t.title).join(", ") : `${o.name}, ${zahl} ${zahl === 1 ? "Mitglied" : "Mitglieder"}`;
      const marke: OrtMarkierung = L.marker([o.lat, o.lng], { icon: markierung(art, zahl), alt: name, zIndexOffset: art === "termin" ? 500 : 0 });
      marke.ort = o;
      marke.on("click", () => setGewaehlt((vorher) => (vorher?.schluessel === o.schluessel ? null : o)));
      if (art === "mitglied") marke.bindTooltip(o.name, { permanent: true, direction: "bottom", offset: [0, 14], className: "ortsname" });
      marken.set(o.schluessel, marke);
      (art === "termin" ? terminGruppe : mitgliederGruppe).addLayer(marke);
    }
    map.addLayer(mitgliederGruppe);
    map.addLayer(terminGruppe);

    // Zuerst ganz Deutschland: Am Umriss erkennt man die Lage auf einen Blick, ein Tipp auf die Zahl führt hinein.
    const grenzen = L.latLngBounds([[47.3, 5.9], [54.9, 15]]);
    for (const o of orteAufKarte) grenzen.extend([o.lat, o.lng]);
    map.fitBounds(grenzen, { padding: [12, 12] });
    beschrifte();

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [orteAufKarte, isLoading, hasData]);

  useEffect(() => {
    for (const [schluessel, marke] of markenRef.current) marke.getElement()?.classList.toggle("gewaehlt", schluessel === gewaehlt?.schluessel);
  }, [gewaehlt]);

  const zeige = (o: Ort) => {
    setGewaehlt(o);
    mapRef.current?.setView([o.lat, o.lng], Math.max(mapRef.current.getZoom(), 9));
    containerRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  };

  // Die Karte in Worten: für Bildschirmleser und für alle, die eine Liste
  // schneller lesen als Punkte auf einer Karte.
  const wohnorte = useMemo(
    () => orteAufKarte.filter((o) => o.mitglieder.length > 0).sort((a, b) => b.mitglieder.length - a.mitglieder.length || a.name.localeCompare(b.name, "de")),
    [orteAufKarte],
  );
  const mitgliederZahl = `${members.length} ${members.length === 1 ? "Mitglied" : "Mitglieder"}`;
  const terminZahl = `${events.length} ${events.length === 1 ? "Veranstaltung" : "Veranstaltungen"}`;

  return (
    <div className={SEITE}>
      <div className={EINBLENDEN_SEITE}>
        <Seitenkopf titel="Mitgliederkarte" />

        {!isLoading && userOptedIn === false && (
          <p className="kartenhinweis">
            Du stehst noch nicht auf der Karte. <Link to="/intern/profil">Im Profil einschalten</Link>
          </p>
        )}

        {isLoading ? (
          <div className="text-center text-muted-foreground py-16">Karte wird geladen…</div>
        ) : !hasData ? (
          <div className="text-center py-16 space-y-2">
            <MapPin size={32} className="mx-auto text-muted-foreground" />
            <p className="text-muted-foreground">
              Noch keine Mitglieder auf der Karte. Aktiviere die Option in deinem{" "}
              <Link to="/intern/profil" className="text-primary underline">
                Profil
              </Link>
              .
            </p>
          </div>
        ) : (
          <>
            <div className={`vereinskarte${dunkel ? " dunkel" : ""}`}>
              <div className="kartenrahmen">
                <div
                  ref={containerRef}
                  role="region"
                  aria-label="Karte der Wohnorte und Veranstaltungen; dieselben Angaben stehen als Liste darunter"
                  className="kartenfeld"
                />
                <p className="legende">
                  <span><i className="punkt-m" />{mitgliederZahl}</span>
                  <span><i className="punkt-t"><CalendarDays size={12} aria-hidden /></i>{terminZahl}</span>
                </p>
                <button type="button" className="rund ton" onClick={() => setHell(dunkel ? "1" : null)} aria-label={dunkel ? "Helle Karte" : "Dunkle Karte"}>
                  {dunkel ? <Sun size={20} /> : <Moon size={20} />}
                </button>
                <div className="zoom">
                  <button type="button" className="rund" onClick={() => mapRef.current?.zoomIn()} aria-label="Vergrößern"><Plus size={20} /></button>
                  <button type="button" className="rund" onClick={() => mapRef.current?.zoomOut()} aria-label="Verkleinern"><Minus size={20} /></button>
                </div>
              </div>

              <div aria-live="polite">
                {gewaehlt && (
                  <div className="ortsleiste">
                    {gewaehlt.termine.length > 0 ? (
                      <ul>
                        {gewaehlt.termine.map((t) => (
                          <li key={t.id}>
                            <Link to={`/intern/veranstaltungen?termin=${t.id}`}>{t.title}</Link>
                            <small>{terminZeit(t)}, {t.location}</small>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p><b>{gewaehlt.name}</b><small>{gewaehlt.mitglieder.join(", ")}</small></p>
                    )}
                    <button type="button" onClick={() => setGewaehlt(null)} aria-label="Schließen"><X size={20} /></button>
                  </div>
                )}
              </div>
            </div>

            <div className="kartenlisten">
              {wohnorte.length > 0 && (
                <details>
                  <summary>Wohnorte <span>{wohnorte.length}</span><ChevronDown size={20} aria-hidden /></summary>
                  <ul>
                    {wohnorte.map((o) => (
                      <li key={o.schluessel}>
                        <button type="button" onClick={() => zeige(o)}><b>{o.name}</b><small>{o.mitglieder.join(", ")}</small></button>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              {events.length > 0 && (
                <details>
                  <summary>Veranstaltungen <span>{events.length}</span><ChevronDown size={20} aria-hidden /></summary>
                  <ul>
                    {events.map((ev) => (
                      <li key={ev.id}>
                        <button type="button" onClick={() => zeige(orteAufKarte.find((o) => o.termine.some((t) => t.id === ev.id))!)}>
                          <b>{ev.title}</b><small>{terminZeit(ev)}, {ev.location}</small>
                        </button>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              <p className="kartenquelle">Lage der Orte: © OpenStreetMap-Mitwirkende</p>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default MemberMap;
