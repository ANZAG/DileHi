import { useCallback, useEffect, useMemo } from "react";
import { queryOptions, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import {
  bibliothekSchluessel, ladeBibliotheksquellen, ladeBilder, ladeDarstellungen, ladeKapitel, ladeKarte, ladeKarten, ladeSeiten,
  ladeTafeln, ladeThemen, ladeVerweise, sucheInBibliothek,
} from "@/daten/bibliothek";
import { gastSchluessel } from "@/daten/bibliothekFreigabe";
import { useAuth } from "@/hooks/useAuth";
import { useGastzugang } from "@/hooks/useBibliothekFreigabe";
import { invokeFunction } from "@/lib/functionError";
import { NEUE_ANSICHT } from "@/lib/neueAnsicht";
import type { BildAdresse, Karte } from "@/lib/bibliothek";
import { useMerker } from "@/hooks/useMerker";

/** Darf die Person lesen, darf sie pflegen – und liest sie als Gast über einen Freigabelink? */
export function useBibliotheksrechte() {
  const { hasPermission } = useAuth();
  const gast = !!useGastzugang().freigabe;
  const pflegen = hasPermission("library.manage");
  return { lesen: gast || pflegen || hasPermission("library.read"), pflegen, gast };
}

/**
 * Eine ganze Liste. Sie bleibt im Speicher, solange die Website offen ist: Wer
 * zurückkommt, sieht sie sofort; ob sie noch stimmt, prüft die Seite nebenbei.
 */
function useListe<T, A = T>(
  schluessel: QueryKey,
  laden: (nachreichen: (liste: T) => void) => Promise<T>,
  auswahl?: (liste: T) => A,
) {
  const client = useQueryClient();
  return useQuery({
    queryKey: schluessel,
    gcTime: Infinity,
    select: auswahl,
    queryFn: () => laden((neu) => {
      // Nach dem Abmelden ist der Speicher leer und soll es bleiben.
      if (client.getQueryState(schluessel)) client.setQueryData(schluessel, neu);
    }),
  });
}

export const useDarstellungen = () => useListe(bibliothekSchluessel.darstellungen(), ladeDarstellungen);

export const useSeiten = () => useListe(bibliothekSchluessel.seiten(), ladeSeiten);

/** Die Karten einer Darstellung, ohne Angabe alle; ohne Text. Geladen wird immer die ganze Liste. */
export const useKarten = (darstellung?: string) =>
  useListe(bibliothekSchluessel.karten(), ladeKarten, useCallback(
    (karten: Karte[]) => (darstellung ? karten.filter((k) => k.presentation_id === darstellung) : karten),
    [darstellung],
  ));

/** Alle Themenseiten, mit Text: Die Seiten brauchen ihn für „gehört zu“, Offen und Prüfliste. */
export const useThemen = () => useListe(bibliothekSchluessel.themen(), ladeThemen);

/** Die ausgearbeiteten Kapitel aller Bände. */
export const useKapitel = () => useListe(bibliothekSchluessel.kapitel(), ladeKapitel);

export const useKarte = (id: string | undefined) =>
  useQuery({
    queryKey: bibliothekSchluessel.karte(id),
    enabled: !!id,
    // Läuft nur mit Kennung (enabled); der Typ weiß das nicht.
    queryFn: () => (id ? ladeKarte(id) : { karte: null, fundstellen: [] }),
  });

export const useQuellen = () => useListe(bibliothekSchluessel.quellen(), ladeBibliotheksquellen);

export const useTafeln = () => useListe(bibliothekSchluessel.tafeln(), ladeTafeln);

/** Welche Fundstelle auf welche Quelle oder Tafel verweist – für „zitiert in“ und den Filter nach Darstellung. */
export const useVerweise = () => useListe(bibliothekSchluessel.verweise(), ladeVerweise);

export const useBilder = () => useListe(bibliothekSchluessel.bilder(), ladeBilder);

export const useSuche = (begriff: string) =>
  useQuery({
    queryKey: bibliothekSchluessel.suche(begriff),
    enabled: begriff.trim().length >= 2,
    queryFn: () => sucheInBibliothek(begriff),
    placeholderData: (vorher) => vorher,
  });

/**
 * `vorschau` liegt in der eigenen Ablage und ist schnell da. Die Adresse der
 * ganzen Datei stellt SharePoint aus, das dauert länger.
 */
type Bildgroesse = "vorschau" | "ganz";

/**
 * Adressen für Bilder. Die Edge Function stellt sie aus; sie gelten ohne
 * Anmeldung, aber nur befristet.
 *
 * Gebündelt: Was die Bilder einer Seite im selben Augenblick anfragen, geht
 * als ein Aufruf der Funktion hinaus statt als Dutzend.
 */
interface Wartend {
  pfad: string;
  groesse: Bildgroesse;
  fertig: (a: BildAdresse | null) => void;
  fehler: (e: unknown) => void;
}
let wartend: Wartend[] = [];
let geplant: ReturnType<typeof setTimeout> | null = null;

async function stueckHolen(teil: Wartend[], groesse: Bildgroesse, share: string | null): Promise<void> {
  try {
    const { urls } = await invokeFunction<{ urls: Record<string, BildAdresse> }>("library-files", {
      body: {
        action: "urls", paths: [...new Set(teil.map((t) => t.pfad))],
        ...(groesse === "vorschau" && { nur: groesse }), ...(share && { share }),
      },
    });
    teil.forEach((t) => t.fertig(urls[t.pfad] ?? null));
  } catch (e) {
    teil.forEach((t) => t.fehler(e));
  }
}

function adresseHolen(pfad: string, groesse: Bildgroesse): Promise<BildAdresse | null> {
  return new Promise((fertig, fehler) => {
    wartend.push({ pfad, groesse, fertig, fehler });
    geplant ??= setTimeout(async () => {
      const runde = wartend;
      wartend = [];
      geplant = null;
      const share = await gastSchluessel();
      for (const g of ["vorschau", "ganz"] as const) {
        const teil = runde.filter((w) => w.groesse === g);
        // Mehr als 100 Pfade nimmt die Funktion je Aufruf nicht an.
        for (let i = 0; i < teil.length; i += 100) void stueckHolen(teil.slice(i, i + 100), g, share);
      }
    }, 15);
  });
}

/** Wie lange eine Adresse als frisch gilt; gültig ist sie länger. */
const FRISCH_MS: Record<Bildgroesse, number> = { vorschau: 60 * 60 * 1000, ganz: 8 * 60 * 1000 };

const adressabfrage = (pfad: string | null, groesse: Bildgroesse) =>
  queryOptions({
    queryKey: bibliothekSchluessel.adresse(pfad, groesse),
    staleTime: FRISCH_MS[groesse],
    gcTime: FRISCH_MS[groesse],
    refetchInterval: FRISCH_MS[groesse],
    retry: 1,
    // Läuft nur mit Pfad (enabled); der Typ weiß das nicht.
    queryFn: () => (pfad ? adresseHolen(pfad, groesse) : null),
  });

/**
 * Die Adressen eines Bildes.
 *
 * @param groesse Mit `vorschau` kommt `full` nur, wenn es keine Vorschau in der
 *   eigenen Ablage gibt. Mit `ganz` kommen beide, die Vorschau meist zuerst.
 */
export function useBildAdresse(pfad: string | null, groesse: Bildgroesse = "ganz"): BildAdresse | null {
  const klein = useQuery({ ...adressabfrage(pfad, "vorschau"), enabled: !!pfad });
  const ohneVorschau = klein.isFetched && !klein.data;
  const ganz = useQuery({ ...adressabfrage(pfad, "ganz"), enabled: !!pfad && (groesse === "ganz" || ohneVorschau) });
  const preview = klein.data?.preview ?? ganz.data?.preview ?? null;
  const full = ganz.data?.full ?? klein.data?.full ?? null;
  return useMemo(() => (preview || full ? { preview, full } : null), [preview, full]);
}

/** So lange haben die Bilder der Seite selbst Vorrang. */
const VORSPRUNG_MS = 600;

/**
 * Holt die Adressen von Bildern, die vermutlich als Nächstes gebraucht werden,
 * etwa die der nächsten Seite: Auf die Adresse wartet man länger als auf das
 * Bild. Die Bilder selbst lädt erst, wer weiterblättert.
 */
export function useAdressenVoraus(pfade: string[]): void {
  const client = useQueryClient();
  const liste = pfade.join("\n");
  useEffect(() => {
    if (!liste) return;
    const t = setTimeout(() => liste.split("\n").forEach((p) => void client.prefetchQuery(adressabfrage(p, "vorschau"))), VORSPRUNG_MS);
    return () => clearTimeout(t);
  }, [client, liste]);
}

/**
 * Die Datei eines 3D-Modells. Anders als ein Bild kommt sie durch die Edge
 * Function: Ein `fetch` direkt bei SharePoint hinge an dessen CORS-Regeln.
 */
export const useModelldatei = (pfad: string) =>
  useQuery({
    queryKey: bibliothekSchluessel.modell(pfad),
    staleTime: Infinity,
    retry: 1,
    queryFn: async () => {
      const share = await gastSchluessel();
      const datei = await invokeFunction<Blob>("library-files", { body: { action: "modell", path: pfad, ...(share && { share }) } });
      return datei.arrayBuffer();
    },
  });

/**
 * „Ich stelle dar: …“ – je Darstellung gemerkt. Die Wahl gilt auf allen Seiten
 * der Darstellung, auch in einem zweiten Reiter.
 */
export const useGewaehlteRolle = (darstellung: string | undefined) =>
  useMerker(darstellung && `bibliothek-rolle-${darstellung}`);

/** Ein Schalter, den sich der Browser merkt. */
function useMerkschalter(schluessel: string): [boolean, (an: boolean) => void] {
  const [wert, setze] = useMerker(schluessel);
  return [wert === "ja", (an) => setze(an ? "ja" : null)];
}

/**
 * Ob Kartennummern im Lesetext ausgeschrieben stehen oder als Fußnote. Wer
 * am Stand Nummern nennt, schaltet sie einmal ein; der Browser merkt es sich.
 */
export const useKartennummern = () => useMerkschalter("bibliothek-kartennummern");

/**
 * Ob Pflegende Kapitel sehen, die noch nicht `bereit` sind. Ausgeschaltet
 * sehen sie das Kapitelbuch wie alle anderen. In der neuen Ansicht sind
 * Entwürfe an, bis jemand sie ausschaltet.
 */
export function useEntwuerfeZeigen(): [boolean, (an: boolean) => void] {
  const { pflegen } = useBibliotheksrechte();
  const [wert, setze] = useMerker("bibliothek-entwuerfe");
  const an = NEUE_ANSICHT ? wert !== "nein" : wert === "ja";
  return [pflegen && an, (neu) => setze(neu ? "ja" : "nein")];
}
