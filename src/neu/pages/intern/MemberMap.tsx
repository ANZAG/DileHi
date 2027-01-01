import { lazy, Suspense, useMemo, useRef, useState } from "react";
import { EINBLENDEN_SEITE } from "@/lib/einblenden";
import { CalendarDays, ChevronDown, MapPin, Moon, Sun, X } from "lucide-react";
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
import { datumDe, zeitpunktDe } from "@/lib/datum";
import { nachMuster } from "@/lib/datumsmuster";
import { SEITE } from "@/lib/layout";
import { Seitenkopf } from "@/neu/components/intern/Seitenkopf";
import { geocodeAdresse, geocodeOrt, type Koordinaten } from "@/lib/geocode";
import type { KartenOrt } from "@/neu/components/karte/buendel";
import type { KartenGriff } from "@/neu/components/karte/Karte";
import { derselbeOrt, ortDerAdresse } from "@/neu/components/karte/orte";

// Das Zeichenprogramm der Karte ist groß; Überschrift und Listen warten nicht darauf.
const Karte = lazy(() => import("@/neu/components/karte/Karte"));

// Feste Leerwerte: Ein neues [] oder {} bei jedem Rendern liesse die Karte
// jedes Mal neu aufbauen.
const KEINE_MITGLIEDER: KartenMitglied[] = [];
const KEINE_TERMINE: KartenTermin[] = [];
const KEINE_ORTE: KartenOrt[] = [];
const NICHTS_NACHGESCHLAGEN: Record<string, Koordinaten> = {};

function terminZeit(t: { start_date: string; all_day: boolean | null }): string {
  return t.all_day ? datumDe(t.start_date) : zeitpunktDe(t.start_date);
}

const MemberMap = () => {
  const { user } = useAuth();
  const karteRef = useRef<KartenGriff>(null);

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
    const alle: KartenOrt[] = [];
    const ort = (art: "m" | "t", lat: number, lng: number, name: string) => {
      const vorhanden = alle.find((o) => o.schluessel.startsWith(art) && (o.name === name || (art === "m" && derselbeOrt(o, { name, lat, lng }))));
      if (!vorhanden) {
        const neu: KartenOrt = { schluessel: `${art}|${name}`, lat, lng, name, mitglieder: [], termine: [] };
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

  const [gewaehlt, setGewaehlt] = useState<KartenOrt[]>(KEINE_ORTE);
  const [gemerkt, setGemerkt] = useMerker("karte-dunkel");
  const dunkel = gemerkt === "1";
  // Neben der Karte stehen die Listen gleich offen, darunter würden sie die Seite nur verlängern.
  const weit = useBreit(1400);

  const zeige = (o: KartenOrt) => {
    setGewaehlt([o]);
    karteRef.current?.zeige(o);
  };
  const gewaehlteTermine = gewaehlt.flatMap((o) => o.termine);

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
              <Suspense fallback={<div className="kartenrahmen"><div className="kartenfeld" /></div>}>
                <Karte griff={karteRef} orte={orteAufKarte} gewaehlt={gewaehlt} waehle={setGewaehlt} dunkel={dunkel}>
                  <button type="button" className="rund ton" onClick={() => setGemerkt(dunkel ? null : "1")} aria-label={dunkel ? "Helle Karte" : "Dunkle Karte"}>
                    {dunkel ? <Sun size={20} /> : <Moon size={20} />}
                  </button>
                </Karte>
              </Suspense>

              <div aria-live="polite">
                {gewaehlt.length > 0 && (
                  <div className="ortsleiste">
                    {gewaehlteTermine.length > 0 ? (
                      <ul>
                        {gewaehlteTermine.map((t) => (
                          <li key={t.id}>
                            <Link to={`/intern/veranstaltungen?termin=${t.id}`}>{t.title}</Link>
                            <small>{terminZeit(t)}, {t.location}</small>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <ul>
                        {gewaehlt.map((o) => <li key={o.schluessel}><b>{o.name}</b><small>{o.mitglieder.join(", ")}</small></li>)}
                      </ul>
                    )}
                    <button type="button" onClick={() => setGewaehlt(KEINE_ORTE)} aria-label="Schließen"><X size={20} /></button>
                  </div>
                )}
              </div>
              <p className="kartenquelle">
                Karte: ©{" "}
                <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap-Mitwirkende</a>, ODbL (<a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noreferrer">Fehler melden</a>). Übersicht: ©{" "}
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
