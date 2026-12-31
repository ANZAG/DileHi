import { useQuery } from "@tanstack/react-query";
import {
  bibliothekSchluessel, ladeBibliotheksquellen, ladeBilder, ladeDarstellungen, ladeKarte, ladeKarten, ladeSeiten,
  ladeTafeln, ladeThemen, ladeVerweise, sucheInBibliothek,
} from "@/daten/bibliothek";
import { gastSchluessel } from "@/daten/bibliothekFreigabe";
import { useAuth } from "@/hooks/useAuth";
import { useGastzugang } from "@/hooks/useBibliothekFreigabe";
import { invokeFunction } from "@/lib/functionError";
import type { BildAdresse } from "@/lib/bibliothek";
import { useMerker } from "@/hooks/useMerker";

/** Darf die Person lesen, darf sie pflegen – und liest sie als Gast über einen Freigabelink? */
export function useBibliotheksrechte() {
  const { hasPermission } = useAuth();
  const gast = !!useGastzugang().freigabe;
  const pflegen = hasPermission("library.manage");
  return { lesen: gast || pflegen || hasPermission("library.read"), pflegen, gast };
}

export const useDarstellungen = () => useQuery({ queryKey: bibliothekSchluessel.darstellungen(), queryFn: ladeDarstellungen });

export const useSeiten = () => useQuery({ queryKey: bibliothekSchluessel.seiten(), queryFn: ladeSeiten });

/** Alle Karten, ohne Text. Für Übersichten und Zählungen; bei einigen Hundert Karten billig. */
export const useKarten = (darstellung?: string) =>
  useQuery({ queryKey: bibliothekSchluessel.karten(darstellung), queryFn: () => ladeKarten(darstellung) });

/** Alle Themenseiten, mit Text: Die Seiten brauchen ihn für „gehört zu“, Offen und Prüfliste. */
export const useThemen = () => useQuery({ queryKey: bibliothekSchluessel.themen(), queryFn: ladeThemen });

export const useKarte = (id: string | undefined) =>
  useQuery({
    queryKey: bibliothekSchluessel.karte(id),
    enabled: !!id,
    // Läuft nur mit Kennung (enabled); der Typ weiß das nicht.
    queryFn: () => (id ? ladeKarte(id) : { karte: null, fundstellen: [] }),
  });

export const useQuellen = () => useQuery({ queryKey: bibliothekSchluessel.quellen(), queryFn: ladeBibliotheksquellen });

export const useTafeln = () => useQuery({ queryKey: bibliothekSchluessel.tafeln(), queryFn: ladeTafeln });

/** Welche Fundstelle auf welche Quelle oder Tafel verweist – für „zitiert in“ und den Filter nach Darstellung. */
export const useVerweise = () => useQuery({ queryKey: bibliothekSchluessel.verweise(), queryFn: ladeVerweise });

export const useBilder = () => useQuery({ queryKey: bibliothekSchluessel.bilder(), queryFn: ladeBilder });

export const useSuche = (begriff: string) =>
  useQuery({
    queryKey: bibliothekSchluessel.suche(begriff),
    enabled: begriff.trim().length >= 2,
    queryFn: () => sucheInBibliothek(begriff),
    placeholderData: (vorher) => vorher,
  });

/**
 * Adressen für Bilder aus SharePoint. Die Edge Function stellt sie aus; sie
 * gelten ohne Anmeldung, aber nur kurz. Nach acht Minuten holt die Seite
 * neue, falls sie offen bleibt; oft sind es dieselben, dann lädt nichts neu.
 *
 * Gebündelt: Was die Bilder einer Seite im selben Augenblick anfragen, geht
 * als ein Aufruf der Funktion hinaus statt als Dutzend.
 */
let wartend: { pfad: string; fertig: (a: BildAdresse | null) => void; fehler: (e: unknown) => void }[] = [];
let geplant: ReturnType<typeof setTimeout> | null = null;

function adresseHolen(pfad: string): Promise<BildAdresse | null> {
  return new Promise((fertig, fehler) => {
    wartend.push({ pfad, fertig, fehler });
    geplant ??= setTimeout(async () => {
      const runde = wartend;
      wartend = [];
      geplant = null;
      const share = await gastSchluessel();
      for (let i = 0; i < runde.length; i += 100) {
        const teil = runde.slice(i, i + 100);
        try {
          const { urls } = await invokeFunction<{ urls: Record<string, BildAdresse> }>("library-files", {
            body: { action: "urls", paths: [...new Set(teil.map((t) => t.pfad))], ...(share && { share }) },
          });
          teil.forEach((t) => t.fertig(urls[t.pfad] ?? null));
        } catch (e) {
          teil.forEach((t) => t.fehler(e));
        }
      }
    }, 15);
  });
}

export const useBildAdresse = (pfad: string | null) =>
  useQuery({
    queryKey: bibliothekSchluessel.adresse(pfad),
    enabled: !!pfad,
    staleTime: 8 * 60 * 1000,
    refetchInterval: 8 * 60 * 1000,
    retry: 1,
    queryFn: () => adresseHolen(pfad!),
  }).data ?? null;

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
 * Ob Pflegende Einleitungen von Kapiteln sehen, die noch nicht `bereit` sind.
 * Ausgeschaltet sehen sie das Kapitelbuch wie alle anderen.
 */
export function useEntwuerfeZeigen(): [boolean, (an: boolean) => void] {
  const { pflegen } = useBibliotheksrechte();
  const [an, setzen] = useMerkschalter("bibliothek-entwuerfe");
  return [pflegen && an, setzen];
}
