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
import { useBreit } from "@/neu/hooks/useBereiche";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "leaflet.markercluster";
import "leaflet.markercluster/dist/MarkerCluster.css";
import { datumDe, zeitpunktDe } from "@/lib/datum";
import { nachMuster } from "@/lib/datumsmuster";
import { SEITE } from "@/lib/layout";
import { Seitenkopf } from "@/neu/components/intern/Seitenkopf";
import { geocodeAdresse, geocodeOrt, type Koordinaten } from "@/lib/geocode";
import { EUROPA, legeGrund, type Flaeche } from "@/neu/components/karte/grund";
import { derselbeOrt, grundname, ortDerAdresse } from "@/neu/components/karte/orte";

// Feste Leerwerte: Ein neues [] oder {} bei jedem Rendern liesse die Karte
// jedes Mal neu aufbauen.
const KEINE_MITGLIEDER: KartenMitglied[] = [];
const KEINE_TERMINE: KartenTermin[] = [];
const NICHTS_NACHGESCHLAGEN: Record<string, Koordinaten> = {};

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
    iconAnchor: [22, 22],
  });
}

function terminZeit(t: { start_date: string; all_day: boolean | null }): string {
  return t.all_day ? datumDe(t.start_date) : zeitpunktDe(t.start_date);
}

/** Abstand, den zwei Markierungen brauchen, damit beide ganz zu sehen sind. */
const ABSTAND = 36;

/**
 * Rückt Termine zur Seite, die auf einer Zahl von Mitgliedern lägen.
 *
 * Nur das Zeichen rückt, nicht die Markierung: Ihr Ort auf der Karte stimmt weiter.
 *
 * @returns Die Flächen, die Zeichen und Ortsnamen danach bedecken.
 */
function entzerre(karte: HTMLElement): Flaeche[] {
  const mitte = (e: HTMLElement) => L.DomUtil.getPosition(e);
  const fest = [...karte.querySelectorAll<HTMLElement>(".marke-mitglied")].map(mitte);
  const termine = [...karte.querySelectorAll<HTMLElement>(".marke-termin")].map((e) => {
    let p = mitte(e);
    for (const m of fest) {
      const weg = p.subtract(m);
      const d = Math.hypot(weg.x, weg.y);
      if (d >= ABSTAND) continue;
      // Liegt beides genau aufeinander, geht der Termin nach rechts oben.
      p = m.add(d < 1 ? L.point(ABSTAND * 0.7, -ABSTAND * 0.7) : weg.multiplyBy(ABSTAND / d));
    }
    const rueck = p.subtract(mitte(e));
    e.style.setProperty("--rueck", `${Math.round(rueck.x)}px ${Math.round(rueck.y)}px`);
    return p;
  });
  const namen = karte.classList.contains("nah")
    ? [...karte.querySelectorAll<HTMLElement>(".ortsname")].map((e): Flaeche => {
        const { x, y } = L.DomUtil.getPosition(e);
        return [x, y, x + e.offsetWidth, y + e.offsetHeight];
      })
    : [];
  return [...namen, ...[...fest, ...termine].map((p): Flaeche => [p.x - 24, p.y - 24, p.x + 24, p.y + 24])];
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
    const alle: Ort[] = [];
    const ort = (art: "m" | "t", lat: number, lng: number, name: string) => {
      const vorhanden = alle.find((o) => o.schluessel.startsWith(art) && (o.name === name || (art === "m" && derselbeOrt(o, { name, lat, lng }))));
      if (!vorhanden) {
        const neu: Ort = { schluessel: `${art}|${name}`, lat, lng, name, mitglieder: [], termine: [] };
        alle.push(neu);
        return neu;
      }
      if (name.length > vorhanden.name.length) vorhanden.name = name;
      return vorhanden;
    };
    for (const m of members) ort("m", m.map_lat, m.map_lng, m.city === "–" ? "Ohne Ortsangabe" : m.city).mitglieder.push(m.display_name ?? "Mitglied");
    for (const e of events) ort("t", e.lat, e.lng, e.location).termine.push(e);
    return alle;
  }, [members, events]);

  const [gewaehlt, setGewaehlt] = useState<Ort | null>(null);
  const [gemerkt, setGemerkt] = useMerker("karte-dunkel");
  const dunkel = gemerkt === "1";
  // Neben der Karte stehen die Listen gleich offen, darunter würden sie die Seite nur verlängern.
  const weit = useBreit(1400);
  const markenRef = useRef(new Map<string, OrtMarkierung>());

  useEffect(() => {
    if (!containerRef.current || !hasData || isLoading) return;

    const map = L.map(containerRef.current, {
      zoomControl: false,
      attributionControl: false,
      maxZoom: 11,
      zoomSnap: 0.5,
      // Sonst bliebe man beim Scrollen durch die Seite in der Karte hängen.
      scrollWheelZoom: false,
      maxBounds: EUROPA.pad(0.15),
    });
    // Ganz herausgeholt füllt Europa die Karte, am Handy wie am großen Bildschirm.
    // Ganze Zahl: Mit einer halben Stufe verschluckt markercluster einzeln stehende Markierungen.
    map.setMinZoom(Math.round(map.getBoundsZoom(EUROPA)));
    mapRef.current = map;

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

    // Zuerst Deutschland und alles, was eingetragen ist: Am Umriss erkennt man die Lage auf einen Blick, ein Tipp auf die Zahl führt hinein.
    const grenzen = L.latLngBounds([[47.3, 5.9], [54.9, 15]]);
    for (const o of orteAufKarte) grenzen.extend([o.lat, o.lng]);
    map.fitBounds(grenzen, { padding: [12, 12] });

    const feld = containerRef.current;
    const zeichneGrund = legeGrund(map, new Set(orteAufKarte.flatMap((o) => [o.name, grundname(o.name)])), () => {
      // Die eigenen Orte tragen ihren Namen erst, wenn genug Platz zwischen den Markierungen ist.
      feld.classList.toggle("nah", map.getZoom() >= 9);
      return entzerre(feld);
    });
    zeichneGrund();
    // Beim Zoomen fasst die Karte Markierungen neu zusammen und verschiebt sie erst danach.
    mitgliederGruppe.on("animationend", zeichneGrund);
    terminGruppe.on("animationend", zeichneGrund);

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
          <div className="karte-und-orte">
            <div className={`vereinskarte${dunkel ? " dunkel" : ""}`}>
              <div className="kartenrahmen">
                <div
                  ref={containerRef}
                  role="region"
                  aria-label="Karte der Wohnorte und Veranstaltungen; dieselben Angaben stehen als Liste darunter"
                  className="kartenfeld"
                />
                <button type="button" className="rund ton" onClick={() => setGemerkt(dunkel ? null : "1")} aria-label={dunkel ? "Helle Karte" : "Dunkle Karte"}>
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
              <p className="kartenquelle">
                Europa, Gewässer und Lage der Orte: ©{" "}
                <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap-Mitwirkende</a>, ODbL. Deutsche Grenzen: ©{" "}
                <a href="https://www.bkg.bund.de" target="_blank" rel="noreferrer">GeoBasis-DE / BKG</a> 2021,{" "}
                <a href="https://www.govdata.de/dl-de/by-2-0" target="_blank" rel="noreferrer">dl-de/by-2-0</a>, vereinfacht. Städte: GeoNames, CC BY 4.0.
              </p>
            </div>

            <div className="kartenlisten">
              {wohnorte.length > 0 && (
                <details open={weit}>
                  <summary><i className="punkt-m" aria-hidden />Wohnorte <span>{mitgliederZahl}</span><ChevronDown size={20} aria-hidden /></summary>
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
                <details open={weit} className="kartentermine">
                  <summary><i className="punkt-t"><CalendarDays size={14} aria-hidden /></i>Veranstaltungen <span>{events.length}</span><ChevronDown size={20} aria-hidden /></summary>
                  <ul>
                    {events.map((ev) => (
                      <li key={ev.id}>
                        <button type="button" onClick={() => zeige(orteAufKarte.find((o) => o.termine.some((t) => t.id === ev.id))!)}>
                          <time dateTime={ev.start_date}><b>{nachMuster(ev.start_date, "d.")}</b>{nachMuster(ev.start_date, nachMuster(ev.start_date, "yyyy") === String(new Date().getFullYear()) ? "MMM" : "MMM yy")}</time>
                          <span><b>{ev.title}</b><small>{ortDerAdresse(ev.location)}</small></span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default MemberMap;
