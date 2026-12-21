import { useEffect, useMemo, useRef } from "react";
import { EINBLENDEN_SEITE } from "@/lib/einblenden";
import { MapPin, Info, CalendarDays } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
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
import L from "leaflet";
import markierung from "leaflet/dist/images/marker-icon.png";
import markierung2x from "leaflet/dist/images/marker-icon-2x.png";
import markierungSchatten from "leaflet/dist/images/marker-shadow.png";
import "leaflet/dist/leaflet.css";
import "leaflet.markercluster";
import "leaflet.markercluster/dist/MarkerCluster.css";
import "leaflet.markercluster/dist/MarkerCluster.Default.css";
import { format, parseISO } from "date-fns";
import { de } from "date-fns/locale";
import { SEITE } from "@/lib/layout";
import { Seitenkopf } from "@/components/intern/Seitenkopf";
import { geocodeAdresse, geocodeOrt, type Koordinaten } from "@/lib/geocode";

// Feste Leerwerte: Ein neues [] oder {} bei jedem Rendern liesse die Karte
// jedes Mal neu aufbauen.
const KEINE_MITGLIEDER: KartenMitglied[] = [];
const KEINE_TERMINE: KartenTermin[] = [];
const NICHTS_NACHGESCHLAGEN: Record<string, Koordinaten> = {};

// Leaflet findet seine Standard-Markierungsbilder nach dem Bündeln nicht selbst.
// Sie kommen vom eigenen Server: Ein fremdes CDN bekäme sonst bei jedem Aufruf
// der Karte die IP-Adresse des Mitglieds.
delete (L.Icon.Default.prototype as unknown as { _getIconUrl?: unknown })._getIconUrl;
L.Icon.Default.mergeOptions({ iconRetinaUrl: markierung2x, iconUrl: markierung, shadowUrl: markierungSchatten });

const eventIcon = new L.DivIcon({
  className: "",
  html: `<div style="background:#c2410c;border:2px solid #fff;border-radius:50%;width:28px;height:28px;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,.35);">
    <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
  </div>`,
  iconSize: [28, 28],
  iconAnchor: [14, 14],
  popupAnchor: [0, -16],
});

function terminZeit(t: { start_date: string; all_day: boolean | null }): string {
  return format(parseISO(t.start_date), t.all_day ? "dd.MM.yyyy" : "dd.MM.yyyy HH:mm", { locale: de });
}

const MemberMap = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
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

  useEffect(() => {
    if (!containerRef.current || !hasData || isLoading) return;

    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    const allPoints: [number, number][] = [
      ...members.map((m) => [m.map_lat, m.map_lng] as [number, number]),
      ...events.map((e) => [e.lat, e.lng] as [number, number]),
    ];

    const avgLat = allPoints.reduce((s, p) => s + p[0], 0) / allPoints.length;
    const avgLng = allPoints.reduce((s, p) => s + p[1], 0) / allPoints.length;

    const map = L.map(containerRef.current).setView([avgLat, avgLng], 6);
    mapRef.current = map;

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map);

    // Getrennte Gruppen für Mitglieder (blau) und Veranstaltungen (orange).
    const createClusterIcon = (color: string) => (cluster: L.MarkerCluster) => {
      const count = cluster.getChildCount();
      return L.divIcon({
        className: "",
        html: `<div style="background:${color};color:#fff;border:2px solid #fff;border-radius:50%;width:34px;height:34px;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:700;box-shadow:0 2px 6px rgba(0,0,0,.35);">${count}</div>`,
        iconSize: [34, 34],
        iconAnchor: [17, 17],
      });
    };

    const memberCluster = L.markerClusterGroup({
      maxClusterRadius: 20,
      spiderfyOnMaxZoom: true,
      showCoverageOnHover: false,
      zoomToBoundsOnClick: true,
      iconCreateFunction: createClusterIcon("#3b82f6"),
    });

    const eventCluster = L.markerClusterGroup({
      maxClusterRadius: 20,
      spiderfyOnMaxZoom: true,
      showCoverageOnHover: false,
      zoomToBoundsOnClick: true,
      iconCreateFunction: createClusterIcon("#c2410c"),
    });

    members.forEach((m) => {
      const popupEl = document.createElement("div");
      popupEl.style.fontSize = "13px";

      const name = document.createElement("strong");
      name.textContent = m.display_name ?? "Mitglied";
      popupEl.appendChild(name);
      popupEl.appendChild(document.createElement("br"));

      const cityEl = document.createElement("span");
      cityEl.style.color = "#666";
      cityEl.textContent = m.city;
      popupEl.appendChild(cityEl);

      memberCluster.addLayer(L.marker([m.map_lat, m.map_lng]).bindPopup(popupEl));
    });

    events.forEach((ev) => {
      const dateStr = terminZeit(ev);
      const popupContent = `
        <div style="font-size:13px;">
          <strong>${ev.title}</strong><br/>
          <span style="color:#666;">${dateStr}</span><br/>
          <span style="color:#888;font-size:11px;">${ev.location}</span>
        </div>
      `;
      eventCluster.addLayer(L.marker([ev.lat, ev.lng], { icon: eventIcon }).bindPopup(popupContent));
    });

    map.addLayer(memberCluster);
    map.addLayer(eventCluster);

    if (allPoints.length > 1) {
      const bounds = L.latLngBounds(allPoints);
      map.fitBounds(bounds, { padding: [40, 40] });
    }

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [members, events, isLoading, hasData, navigate]);

  // Aus drei verschachtelten Bedingungen zusammengesetzt stand hier
  // „(1 Mitglieder“.
  const gezaehlt = [
    members.length > 0 ? `${members.length} ${members.length === 1 ? "Mitglied" : "Mitglieder"}` : null,
    events.length > 0 ? `${events.length} ${events.length === 1 ? "Veranstaltung" : "Veranstaltungen"}` : null,
  ].filter(Boolean);

  // Die Karte in Worten: für Bildschirmleser und für alle, die eine Liste
  // schneller lesen als Punkte auf einer Karte.
  const orteMitAnzahl = useMemo(() => {
    const anzahl = new Map<string, number>();
    for (const m of members) anzahl.set(m.city, (anzahl.get(m.city) ?? 0) + 1);
    return [...anzahl].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "de"));
  }, [members]);

  return (
    <div className={SEITE}>
      <div className={EINBLENDEN_SEITE}>
        <Seitenkopf
          titel="Mitgliederkarte"
          untertitel={<>
            Zeigt die Wohnorte aller Mitglieder und kommende Veranstaltungen.
            {gezaehlt.length > 0 && ` (${gezaehlt.join(", ")})`}
          </>}
        />

        <div className="flex items-center gap-4 text-xs text-muted-foreground mb-4">
          <span className="flex items-center gap-1.5">
            <MapPin size={14} className="text-[#3b82f6]" /> Mitglieder
          </span>
          <span className="flex items-center gap-1.5">
            <CalendarDays size={14} className="text-orange-700" /> Veranstaltungen
          </span>
        </div>

        {!isLoading && userOptedIn === false && (
          <div className="flex items-start gap-2 p-3 mb-4 rounded-lg border bg-muted/50 text-sm">
            <Info size={16} className="text-primary mt-0.5 shrink-0" />
            <p>
              Du bist noch nicht auf der Karte sichtbar. Aktiviere die Option in deinem{" "}
              <Link to="/intern/profil" className="text-primary underline font-medium">
                Profil
              </Link>
              , um deinen Wohnort für andere Mitglieder anzuzeigen.
            </p>
          </div>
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
            <div
              role="region"
              aria-label="Karte der Wohnorte und Veranstaltungen; dieselben Angaben stehen als Liste darunter"
              className="rounded-lg border overflow-hidden isolate"
              style={{ height: "500px" }}
            >
              <div ref={containerRef} style={{ height: "100%", width: "100%" }} />
            </div>

            <div className="mt-8 grid gap-8 sm:grid-cols-2">
              {orteMitAnzahl.length > 0 && (
                <section>
                  <h2 className="font-serif text-lg font-semibold mb-2">Wohnorte</h2>
                  <ul className="text-sm divide-y">
                    {orteMitAnzahl.map(([ort, anzahl]) => (
                      <li key={ort} className="flex justify-between gap-3 py-1.5">
                        <span className="min-w-0 break-words">{ort === "–" ? "Ohne Ortsangabe" : ort}</span>
                        <span className="shrink-0 tabular-nums text-muted-foreground">
                          {anzahl} {anzahl === 1 ? "Mitglied" : "Mitglieder"}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {events.length > 0 && (
                <section>
                  <h2 className="font-serif text-lg font-semibold mb-2">Veranstaltungen</h2>
                  <ul className="text-sm divide-y">
                    {events.map((ev) => (
                      <li key={ev.id} className="py-1.5">
                        <Link to={`/intern/veranstaltungen?termin=${ev.id}`} className="font-medium text-primary hover:underline break-words">
                          {ev.title}
                        </Link>
                        <span className="block text-muted-foreground">
                          <time dateTime={ev.start_date}>{terminZeit(ev)}</time> · {ev.location}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default MemberMap;
